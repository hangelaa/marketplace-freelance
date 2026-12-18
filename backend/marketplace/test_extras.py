"""تست‌های قابلیت‌های تکمیلی تکلیف ۵: اعلان‌ها (۷.۱) و پروفایل حرفه‌ای (۷.۲)."""
from .test_lifecycle import ADMIN, FREE, OTHER, OWNER, LifecycleBase


class NotificationTests(LifecycleBase):
    def kinds(self, email):
        self.login(email)
        res = self.client.get("/api/my/notifications/")
        self.assertEqual(res.status_code, 200)
        return [item["kind"] for item in res.json()["results"]]

    def test_full_lifecycle_creates_notifications_for_the_right_people(self):
        project_id = self.completed_project()
        self.login(OWNER)
        self.call("post", f"/api/projects/{project_id}/reviews/", {"rating": 5, "feedback": "Great"})

        owner = self.kinds(OWNER)
        self.assertEqual(owner.count("proposal_received"), 2)  # دو پیشنهاد
        self.assertIn("work_submitted", owner)
        self.assertNotIn("proposal_accepted", owner)

        free = self.kinds(FREE)
        for kind in ("proposal_accepted", "project_completed", "review_received"):
            self.assertIn(kind, free)

        self.assertEqual(self.kinds(OTHER), ["proposal_rejected"])  # پیشنهاد دوم خودکار رد شد

    def test_revision_request_notifies_freelancer(self):
        project_id = self.accepted_project()
        self.deliver(project_id)
        self.login(OWNER)
        self.call("post", f"/api/projects/{project_id}/request-revision/", {"note": "Fix header"})
        self.assertIn("revision_requested", self.kinds(FREE))

    def test_manual_reject_notifies_freelancer(self):
        project_id = self.create_project()
        self.submit(project_id)
        self.login(OWNER)
        proposal_id = self.scalar("SELECT ProposalID FROM dbo.Proposals WHERE ProjectID = %s", [project_id])
        self.assertEqual(self.call("post", f"/api/proposals/{proposal_id}/reject/").status_code, 200)
        self.assertEqual(self.kinds(FREE), ["proposal_rejected"])

    def test_messages_create_one_unread_notification_per_project_and_reading_clears_it(self):
        project_id = self.accepted_project()
        self.login(OWNER)
        for text in ("hi", "are you there?"):
            self.call("post", f"/api/projects/{project_id}/messages/", {"body": text})
        self.assertEqual(self.kinds(FREE).count("message_received"), 1)

        self.login(FREE)
        self.client.get(f"/api/projects/{project_id}/messages/")  # دیدن گفتگو
        unread = self.client.get("/api/my/notifications/?unread=1").json()["results"]
        self.assertFalse([item for item in unread if item["kind"] == "message_received"])

    def test_mark_read_only_touches_own_notifications(self):
        self.accepted_project()
        self.login(FREE)
        mine = self.client.get("/api/my/notifications/").json()
        self.assertGreater(mine["unread_count"], 0)
        others = self.scalar("SELECT NotificationID FROM dbo.Notifications WHERE UserID = %s", [self.other])

        res = self.call("post", "/api/my/notifications/read/", {"ids": [others]})
        self.assertEqual(res.status_code, 200)
        self.assertIsNone(self.scalar("SELECT ReadAt FROM dbo.Notifications WHERE NotificationID = %s", [others]))

        res = self.call("post", "/api/my/notifications/read/", {"all": True})
        self.assertEqual(res.json()["unread_count"], 0)
        self.assertEqual(self.call("post", "/api/my/notifications/read/", {"ids": []}).status_code, 400)

    def test_requires_login_and_regular_user(self):
        self.client.post("/api/auth/logout/")
        self.assertEqual(self.client.get("/api/my/notifications/").status_code, 401)
        self.login(ADMIN)
        self.assertEqual(self.client.get("/api/my/notifications/").status_code, 403)


class ProfessionalProfileTests(LifecycleBase):
    def test_add_list_and_delete_portfolio_and_certificates(self):
        self.login(FREE)
        res = self.call("post", "/api/profile/portfolio/", {"title": "Shop", "description": "Django shop", "url": "https://example.test/shop"})
        self.assertEqual(res.status_code, 201, res.content)
        portfolio_id = res.json()["item"]["id"]
        res = self.call("post", "/api/profile/certificates/", {"title": "Python Cert", "issuer": "PSF", "issue_date": "2025-05-01"})
        self.assertEqual(res.status_code, 201, res.content)
        certificate_id = res.json()["item"]["id"]

        public = self.client.get(f"/api/users/{self.freelancer}/").json()
        self.assertEqual([item["title"] for item in public["portfolio"]], ["Shop"])
        self.assertEqual([item["title"] for item in public["certificates"]], ["Python Cert"])
        self.assertNotIn("email", public)

        self.login(OTHER)  # دیگران نمی‌توانند حذف کنند
        self.assertEqual(self.call("post", f"/api/profile/portfolio/{portfolio_id}/delete/").status_code, 404)
        self.login(FREE)
        self.assertEqual(self.call("post", f"/api/profile/portfolio/{portfolio_id}/delete/").status_code, 200)
        self.assertEqual(self.call("post", f"/api/profile/certificates/{certificate_id}/delete/").status_code, 200)
        self.assertEqual(self.client.get("/api/profile/").json()["portfolio"], [])

    def test_validation(self):
        self.login(FREE)
        res = self.call("post", "/api/profile/portfolio/", {"title": "", "url": "javascript:alert(1)"})
        self.assertEqual(res.status_code, 400)
        self.assertIn("title", res.json()["fields"])
        self.assertIn("url", res.json()["fields"])
        res = self.call("post", "/api/profile/certificates/", {"title": "X", "issue_date": "2999-01-01"})
        self.assertEqual(res.status_code, 400)
        self.assertIn("issue_date", res.json()["fields"])

    def test_completed_project_count_shows_on_profile(self):
        self.completed_project()
        public = self.client.get(f"/api/users/{self.freelancer}/").json()
        self.assertEqual(public["completed_as_freelancer"], 1)
