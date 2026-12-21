import json
import hashlib
import re
from unittest.mock import patch

from django.contrib.auth import authenticate
from django.core import mail
from django.core.cache import cache
from django.db import connection
from django.test import RequestFactory, TestCase
from django.urls import reverse

from accounts.registration import api_register

# ساختار جدول dbo.Users شبیه schema.sql (برای تست روی SQLite)
USERS_DDL = """
CREATE TABLE dbo.Users (
    UserID INTEGER PRIMARY KEY AUTOINCREMENT,
    FirstName TEXT NOT NULL,
    LastName TEXT NOT NULL,
    Email TEXT NOT NULL UNIQUE,
    Mobile TEXT NULL,
    PasswordHash TEXT NOT NULL,
    AccountStatus TEXT NOT NULL DEFAULT 'Active',
    UserType TEXT NOT NULL DEFAULT 'Regular',
       DashboardPreference TEXT NULL CONSTRAINT CK_Users_DashboardPreference CHECK (DashboardPreference IN ('employer', 'freelancer')),
    CreatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)
"""
STRONG = "Str0ng!Pass-123"


class RegistrationFlowTests(TestCase):
    @classmethod
    def setUpClass(cls):
        # SQLite اسکیمای dbo را ندارد؛ یک دیتابیس حافظه‌ای با نام dbo وصل می‌کنیم
        connection.ensure_connection()
        connection.connection.create_function("SYSDATETIME", 0, lambda: "2026-01-01 00:00:00")
        connection.connection.create_function(
            "HASH_PASSWORD", 1,
            lambda value: hashlib.sha256(value.encode("utf-16le")).hexdigest(),
        )
        with connection.cursor() as cursor:
            cursor.execute("ATTACH DATABASE ':memory:' AS dbo")
            cursor.execute(USERS_DDL)
            cursor.execute("""
                CREATE TRIGGER dbo.hash_password AFTER INSERT ON Users
                BEGIN
                    UPDATE Users SET PasswordHash = HASH_PASSWORD(NEW.PasswordHash)
                    WHERE UserID = NEW.UserID;
                END
            """)
        super().setUpClass()

    def setUp(self):
        cache.clear()  # شمارنده‌ی محدودیت درخواست بین تست‌ها پاک شود

    def post(self, name, payload):
        return self.client.post(reverse(name), data=json.dumps(payload), content_type="application/json")

    def register(self, **overrides):
        body = {"fullName": "Hana Hatami", "email": "hana@example.test", "password": STRONG}
        return self.post("api-register", {**body, **overrides})

    def login(self, email="hana@example.test", password=STRONG):
        return self.post("api-login", {"email": email, "password": password})

    def stored_row(self, email="hana@example.test"):
        with connection.cursor() as cursor:
            cursor.execute("SELECT FirstName, LastName, PasswordHash, AccountStatus, UserType FROM dbo.Users WHERE Email = %s", [email])
            return cursor.fetchone()

    # ---------- ثبت‌نام
    def test_register_saves_split_name_and_pbkdf2_hash(self):
        res = self.register()
        self.assertEqual(res.status_code, 201)
        first, last, pwd_hash, status, user_type = self.stored_row()
        self.assertEqual((first, last), ("Hana", "Hatami"))
        self.assertTrue(pwd_hash.startswith("pbkdf2_sha256$"))   # هش امن
        self.assertNotIn(STRONG, pwd_hash)                        # متن ساده نیست
        self.assertEqual((status, user_type), ("Active", "Regular"))

    def test_dashboard_survives_login_without_changing_user_type(self):
        self.assertEqual(self.register(dashboardPreference="employer").status_code, 201)
        self.assertEqual(self.login().status_code, 200)
        self.assertEqual(self.client.get(reverse("api-me")).json().get("dashboardPreference"), "employer")
        self.assertEqual(self.stored_row()[-1], "Regular")

    def test_dashboard_rejects_privilege_as_registration_preference(self):
        self.assertEqual(self.register(dashboardPreference="Admin").status_code, 400)
        self.assertIsNone(self.stored_row())

    def test_session_reports_database_user_type(self):
        self.register()
        self.assertEqual(self.login().status_code, 200)
        self.assertEqual(self.client.get(reverse("api-me")).json().get("userType"), "Regular")
        with connection.cursor() as cursor:
            cursor.execute("UPDATE dbo.Users SET UserType = 'Admin' WHERE Email = %s", ["hana@example.test"])
        self.assertEqual(self.client.get(reverse("api-me")).json().get("userType"), "Admin")

    def test_dashboard_switch_is_session_scoped_and_persistent(self):
        path = "/api/auth/dashboard-preference/"
        def save(value):
            return self.client.post(path, {"dashboardPreference": value, "userId": 999}, content_type="application/json")

        self.assertEqual(save("employer").status_code, 401)
        self.register()
        self.login()
        self.assertIsNone(self.client.get(reverse("api-me")).json()["dashboardPreference"])
        self.assertEqual(save("freelancer").status_code, 200)
        for invalid in ["Admin", None, [], "Employer"]:
            self.assertEqual(save(invalid).status_code, 400)
        self.client.logout()
        self.login()
        self.assertEqual(self.client.get(reverse("api-me")).json()["dashboardPreference"], "freelancer")
        self.assertEqual(self.stored_row()[-1], "Regular")

    def test_register_single_word_name(self):
        self.assertEqual(self.register(fullName="Madonna").status_code, 201)
        self.assertEqual(self.stored_row()[:2], ("Madonna", ""))

    def test_register_duplicate_email_case_insensitive(self):
        self.register()
        res = self.register(email="HANA@Example.test")
        self.assertEqual(res.status_code, 409)
        self.assertIn("error", res.json())

    def test_register_validation_errors(self):
        self.assertEqual(self.register(email="bad").status_code, 400)
        self.assertEqual(self.register(fullName="  ").status_code, 400)
        self.assertEqual(self.register(password="12345678").status_code, 400)  # ضعیف
        self.assertEqual(self.register(password="short").status_code, 400)

    def test_registered_user_can_login(self):
        self.register()
        self.assertEqual(self.login().status_code, 200)
        self.assertEqual(self.client.get(reverse("api-me")).json()["name"], "Hana Hatami")
        self.assertEqual(self.login(password="Wrong!Pass-999").status_code, 401)

    def test_register_with_database_password_trigger_can_login(self):
        factory = RequestFactory()
        registration_request = factory.post(
            "/api/auth/register/",
            data=json.dumps({"fullName": "Hana Hatami", "email": "hana@example.test", "password": STRONG}),
            content_type="application/json",
        )
        self.assertEqual(api_register(registration_request).status_code, 201)
        login_request = factory.post("/api/auth/login/", content_type="application/json")
        self.assertIsNotNone(authenticate(login_request, email="hana@example.test", password=STRONG))

    # ---------- بازیابی رمز
    def reset_link(self):
        self.post("api-password-reset", {"email": "hana@example.test"})
        match = re.search(r"uid=([^&\s]+)&token=(\S+)", mail.outbox[-1].body)
        return match.group(1), match.group(2)

    def test_reset_flow_and_single_use(self):
        self.register()
        uid, token = self.reset_link()
        new = "N3w!Password-456"
        ok = self.post("api-password-reset-confirm", {"uid": uid, "token": token, "password": new})
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(self.login(password=STRONG).status_code, 401)   # رمز قدیمی
        self.assertEqual(self.login(password=new).status_code, 200)      # رمز جدید
        again = self.post("api-password-reset-confirm", {"uid": uid, "token": token, "password": "An0ther!Pass-789"})
        self.assertEqual(again.status_code, 400)                         # لینک مصرف‌شده

    def test_reset_invalid_token_and_weak_password(self):
        self.register()
        uid, token = self.reset_link()
        bad = self.post("api-password-reset-confirm", {"uid": uid, "token": "bad-token", "password": STRONG})
        self.assertEqual(bad.status_code, 400)
        weak = self.post("api-password-reset-confirm", {"uid": uid, "token": token, "password": "12345678"})
        self.assertEqual(weak.status_code, 400)

    def test_reset_expired_token(self):
        self.register()
        uid, token = self.reset_link()
        with patch("django.contrib.auth.tokens.PasswordResetTokenGenerator._now") as now:
            from datetime import datetime, timedelta
            now.return_value = datetime.now() + timedelta(hours=2)
            res = self.post("api-password-reset-confirm", {"uid": uid, "token": token, "password": STRONG + "x"})
        self.assertEqual(res.status_code, 400)

    def test_reset_request_does_not_reveal_email(self):
        self.register()
        known = self.post("api-password-reset", {"email": "hana@example.test"})
        sent = len(mail.outbox)
        unknown = self.post("api-password-reset", {"email": "ghost@example.test"})
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(known.json(), unknown.json())
        self.assertEqual(len(mail.outbox), sent)

    def test_blocked_account_gets_no_reset_mail(self):
        self.register()
        with connection.cursor() as cursor:
            cursor.execute("UPDATE dbo.Users SET AccountStatus = 'Blocked' WHERE Email = %s", ["hana@example.test"])
        self.post("api-password-reset", {"email": "hana@example.test"})
        self.assertEqual(len(mail.outbox), 0)
