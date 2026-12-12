"""تست‌های تکلیف ۵: فضای کاری، چرخه‌ی حیات، پیام‌ها، امتیازدهی، جستجو و فیلتر پروژه‌ها."""
from .test_marketplace import MarketplaceTestCase

OWNER, FREE, OTHER, ADMIN = "owner@example.test", "free@example.test", "other@example.test", "admin@example.test"
WORK = {"description": "First version", "result_url": "https://example.test/result-1"}


class LifecycleBase(MarketplaceTestCase):
    def accepted_project(self, **overrides):
        """پروژه‌ی Open با دو پیشنهاد؛ پیشنهاد فریلنسر اصلی پذیرفته می‌شود. خروجی: شناسه‌ی پروژه."""
        project_id = self.create_project(**overrides)
        self.submit(project_id)
        self.submit(project_id, email=OTHER, amount="900")
        self.login(OWNER)
        proposal_id = self.scalar("SELECT ProposalID FROM dbo.Proposals WHERE ProjectID = %s AND FreelancerID = %s", [project_id, self.freelancer])
        self.assertEqual(self.call("post", f"/api/proposals/{proposal_id}/accept/").status_code, 200)
        return project_id

    def status(self, project_id):
        return self.scalar("SELECT ProjectStatus FROM dbo.Projects WHERE ProjectID = %s", [project_id])

    def deliver(self, project_id, **overrides):
        self.login(FREE)
        return self.call("post", f"/api/projects/{project_id}/submissions/", {**WORK, **overrides})

    def completed_project(self):
        project_id = self.accepted_project()
        self.assertEqual(self.deliver(project_id).status_code, 201)
        self.login(OWNER)
        self.assertEqual(self.call("post", f"/api/projects/{project_id}/approve/").status_code, 200)
        return project_id


# ============================================================ فضای کاری
class WorkspaceTests(LifecycleBase):
    def test_only_client_and_selected_freelancer_can_enter(self):
        project_id = self.accepted_project()
        for email, expected in ((OWNER, 200), (FREE, 200), (OTHER, 403), (ADMIN, 403)):
            self.login(email)
            self.assertEqual(self.client.get(f"/api/projects/{project_id}/workspace/").status_code, expected, email)

    def test_workspace_content_for_both_roles(self):
        project_id = self.accepted_project()
        self.login(FREE)
        data = self.client.get(f"/api/projects/{project_id}/workspace/").json()
        self.assertEqual((data["my_role"], data["status"], data["client"]["name"], data["freelancer"]["name"]),
                         ("freelancer", "In Progress", "Olivia Owner", "Farid Freelancer"))
        self.assertEqual((data["agreement"]["amount"], data["agreement"]["estimated_days"], data["agreement"]["pricing_type"]), ("1200.00", 10, "Fixed"))
        self.assertEqual(data["project"]["title"], "Build a shop")
        self.assertIn("submit_work", data["actions"])
        self.login(OWNER)
        self.assertEqual(self.client.get(f"/api/projects/{project_id}/workspace/").json()["actions"], ["send_message"])

    def test_workspace_does_not_exist_before_acceptance(self):
        project_id = self.create_project()
        self.submit(project_id)
        self.login(OWNER)
        self.assertEqual(self.client.get(f"/api/projects/{project_id}/workspace/").status_code, 409)
        self.login(FREE)
        self.assertEqual(self.client.get(f"/api/projects/{project_id}/workspace/").status_code, 403)
        self.assertEqual(self.client.get("/api/projects/9999/workspace/").status_code, 404)

    def test_my_workspaces_lists_both_sides(self):
        project_id = self.accepted_project()
        self.login(OWNER)
        mine = self.client.get("/api/my/workspaces/").json()["results"]
        self.assertEqual([(w["project_id"], w["my_role"], w["other_party"]) for w in mine], [(project_id, "client", "Farid Freelancer")])
        self.login(FREE)
        self.assertEqual(self.client.get("/api/my/workspaces/").json()["results"][0]["my_role"], "freelancer")
        self.login(OTHER)
        self.assertEqual(self.client.get("/api/my/workspaces/").json()["results"], [])


# ============================================================ تحویل، اصلاح و تکمیل
class DeliveryTests(LifecycleBase):
    def test_full_lifecycle_with_history(self):
        project_id = self.accepted_project()
        self.assertEqual(self.deliver(project_id).json()["submission"]["version"], 1)
        self.assertEqual(self.status(project_id), "Submitted")

        self.login(OWNER)
        revision = self.call("post", f"/api/projects/{project_id}/request-revision/", {"note": "Please fix the header"})
        self.assertEqual((revision.status_code, revision.json()["project"]["status"]), (200, "Requested Revision"))

        second = self.deliver(project_id, description="Fixed version", result_url="https://example.test/result-2")
        self.assertEqual((second.status_code, second.json()["submission"]["version"]), (201, 2))

        self.login(OWNER)
        self.assertEqual(self.call("post", f"/api/projects/{project_id}/approve/").json()["project"]["status"], "Completed")
        history = self.client.get(f"/api/projects/{project_id}/workspace/").json()["submissions"]
        self.assertEqual([(h["version"], h["status"]) for h in history], [(1, "Revision Requested"), (2, "Approved")])
        self.assertEqual(history[0]["review_note"], "Please fix the header")  # تاریخچه حفظ شده است
        self.assertIsNotNone(history[1]["reviewed_at"])

    def test_only_selected_freelancer_can_deliver(self):
        project_id = self.accepted_project()
        for email in (OWNER, OTHER, ADMIN):
            self.login(email)
            self.assertEqual(self.call("post", f"/api/projects/{project_id}/submissions/", WORK).status_code, 403, email)
        self.assertEqual(self.status(project_id), "In Progress")

    def test_delivery_only_in_allowed_statuses_and_validated(self):
        open_id = self.create_project(title="Still open")
        self.login(FREE)
        self.assertEqual(self.call("post", f"/api/projects/{open_id}/submissions/", WORK).status_code, 403)   # فضای کاری ندارد
        project_id = self.accepted_project()
        self.login(FREE)
        for bad in ({}, {"description": "x"}, {"description": "x", "result_url": "not a url"}, {"description": "x", "result_url": "ftp://host/file"}):
            res = self.call("post", f"/api/projects/{project_id}/submissions/", bad)
            self.assertEqual(res.status_code, 400, bad)
        self.assertEqual(self.deliver(project_id).status_code, 201)
        self.assertEqual(self.deliver(project_id).status_code, 409)   # در انتظار بررسی است، تحویل دوم نه

    def test_only_owner_can_approve_or_request_revision(self):
        project_id = self.accepted_project()
        self.deliver(project_id)
        for email in (FREE, OTHER, ADMIN):
            self.login(email)
            self.assertEqual(self.call("post", f"/api/projects/{project_id}/approve/").status_code, 403, email)
            self.assertEqual(self.call("post", f"/api/projects/{project_id}/request-revision/", {"note": "x"}).status_code, 403, email)
        self.assertEqual(self.status(project_id), "Submitted")

    def test_decisions_need_submitted_status_and_a_note(self):
        project_id = self.accepted_project()
        self.login(OWNER)
        self.assertEqual(self.call("post", f"/api/projects/{project_id}/approve/").status_code, 409)           # هنوز تحویل نشده
        self.assertEqual(self.call("post", f"/api/projects/{project_id}/request-revision/", {"note": "x"}).status_code, 409)
        self.deliver(project_id)
        self.login(OWNER)
        self.assertEqual(self.call("post", f"/api/projects/{project_id}/request-revision/", {"note": "  "}).status_code, 400)
        self.assertEqual(self.status(project_id), "Submitted")

    def test_completed_project_is_frozen(self):
        project_id = self.completed_project()
        self.assertEqual(self.status(project_id), "Completed")
        self.login(OWNER)
        self.assertEqual(self.call("put", f"/api/projects/{project_id}/", self.project_payload()).status_code, 409)
        self.assertEqual(self.call("post", f"/api/projects/{project_id}/approve/").status_code, 409)
        self.assertEqual(self.call("post", f"/api/projects/{project_id}/cancel/").status_code, 409)
        self.assertEqual(self.deliver(project_id).status_code, 409)
        self.assertEqual(self.submit(project_id, email=OTHER).status_code, 409)       # پیشنهاد جدید نه (غیر Open)

    def test_delivery_is_atomic(self):
        from unittest.mock import patch
        from marketplace import workspace as module

        project_id = self.accepted_project()
        self.login(FREE)
        with patch.object(module, "insert", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.call("post", f"/api/projects/{project_id}/submissions/", WORK)
        self.assertEqual(self.status(project_id), "In Progress")                       # تغییر وضعیت هم برگشت
        self.assertEqual(self.scalar("SELECT COUNT(*) FROM dbo.ProjectSubmissions"), 0)

    def test_cancel_rules(self):
        draft_id = self.create_project(publish=False)
        self.assertEqual(self.call("post", f"/api/projects/{draft_id}/cancel/").json()["project"]["status"], "Cancelled")
        open_id = self.create_project(title="To cancel")
        self.submit(open_id)
        self.login(OTHER)
        self.assertEqual(self.call("post", f"/api/projects/{open_id}/cancel/").status_code, 403)   # فقط مالک
        self.login(OWNER)
        self.assertEqual(self.call("post", f"/api/projects/{open_id}/cancel/").status_code, 200)
        self.assertEqual(self.scalar("SELECT ProposalStatus FROM dbo.Proposals WHERE ProjectID = %s", [open_id]), "Rejected")
        self.assertEqual(self.submit(open_id, email=OTHER).status_code, 409)                     # لغوشده پیشنهاد نمی‌گیرد
        progress_id = self.accepted_project(title="In progress")
        self.login(OWNER)
        self.assertEqual(self.call("post", f"/api/projects/{progress_id}/cancel/").status_code, 409)

    def test_transition_table_blocks_illegal_moves(self):
        from marketplace.workspace import TRANSITIONS, transition_project
        from marketplace.common import ApiError

        project_id = self.accepted_project()
        with self.assertRaises(ApiError):
            transition_project(project_id, "In Progress", "Completed")      # پرش از چرخه‌ی حیات
        self.assertEqual(TRANSITIONS["Completed"], ())
        self.assertEqual(self.status(project_id), "In Progress")


# ============================================================ پیام‌ها
class MessagingTests(LifecycleBase):
    def send(self, email, project_id, body="Hello"):
        self.login(email)
        return self.call("post", f"/api/projects/{project_id}/messages/", {"body": body})

    def test_exchange_history_and_read_status(self):
        project_id = self.accepted_project()
        first = self.send(OWNER, project_id, "Hi Farid")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.json()["message"]["sender"]["name"], "Olivia Owner")
        self.send(FREE, project_id, "Hi Olivia")

        self.login(FREE)
        unread = self.client.get("/api/my/unread/").json()
        self.assertEqual((unread["total"], unread["projects"]), (1, [{"project_id": project_id, "unread": 1}]))
        self.assertEqual(self.client.get(f"/api/projects/{project_id}/workspace/").json()["unread_messages"], 1)

        history = self.client.get(f"/api/projects/{project_id}/messages/").json()
        self.assertEqual([(m["body"], m["is_mine"]) for m in history["results"]], [("Hi Farid", False), ("Hi Olivia", True)])
        self.assertIsNone(history["results"][0]["read_at"])                    # پاسخ همین درخواست وضعیت قبلی را نشان می‌دهد
        self.assertEqual(history["marked_read"], 1)
        self.assertEqual(self.client.get("/api/my/unread/").json()["total"], 0)  # حالا خوانده شده

        self.login(OWNER)                                                       # پیام فریلنسر هنوز برای کارفرما خوانده‌نشده است
        self.assertEqual(self.client.get("/api/my/unread/").json()["total"], 1)
        again = self.client.get(f"/api/projects/{project_id}/messages/").json()["results"]
        self.assertIsNotNone(again[0]["read_at"])                               # پیام کارفرما توسط فریلنسر خوانده شده

    def test_polling_with_after_id_and_limit(self):
        project_id = self.accepted_project()
        ids = [self.send(OWNER, project_id, f"m{i}").json()["message"]["id"] for i in range(5)]
        self.login(FREE)
        newer = self.client.get(f"/api/projects/{project_id}/messages/?after_id={ids[2]}").json()["results"]
        self.assertEqual([m["body"] for m in newer], ["m3", "m4"])
        last_two = self.client.get(f"/api/projects/{project_id}/messages/?limit=2").json()["results"]
        self.assertEqual([m["body"] for m in last_two], ["m3", "m4"])           # آخرین‌ها، به ترتیب قدیمی به جدید
        self.assertEqual(self.client.get(f"/api/projects/{project_id}/messages/?after_id=abc").status_code, 400)

    def test_outsiders_cannot_read_or_send(self):
        project_id = self.accepted_project()
        self.send(OWNER, project_id, "secret")
        for email in (OTHER, ADMIN):
            self.login(email)
            self.assertEqual(self.client.get(f"/api/projects/{project_id}/messages/").status_code, 403, email)
            self.assertEqual(self.call("post", f"/api/projects/{project_id}/messages/", {"body": "hi"}).status_code, 403, email)
        self.assertEqual(self.scalar("SELECT COUNT(*) FROM dbo.ProjectMessages"), 1)
        self.login(OTHER)
        self.assertEqual(self.client.get("/api/my/unread/").json()["total"], 0)

    def test_message_validation(self):
        project_id = self.accepted_project()
        self.login(OWNER)
        for bad in ({}, {"body": "   "}, {"body": "x" * 2001}, {"body": 5}):
            self.assertEqual(self.call("post", f"/api/projects/{project_id}/messages/", bad).status_code, 400, bad)

    def test_no_messages_before_acceptance(self):
        project_id = self.create_project()
        self.assertEqual(self.send(OWNER, project_id).status_code, 409)


# ============================================================ امتیاز و نظر
class ReviewTests(LifecycleBase):
    def review(self, email, project_id, rating=5, feedback="Great", **extra):
        self.login(email)
        return self.call("post", f"/api/projects/{project_id}/reviews/", {"rating": rating, "feedback": feedback, **extra})

    def test_only_after_completion(self):
        project_id = self.accepted_project()
        self.assertEqual(self.review(OWNER, project_id).status_code, 409)
        self.deliver(project_id)
        self.assertEqual(self.review(OWNER, project_id).status_code, 409)      # Submitted هنوز Completed نیست
        self.assertEqual(self.scalar("SELECT COUNT(*) FROM dbo.Reviews"), 0)

    def test_both_parties_review_once_each(self):
        project_id = self.completed_project()
        first = self.review(OWNER, project_id, 5, "Excellent work")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.json()["review"]["rating"], 5)
        self.assertEqual(self.review(OWNER, project_id, 4).status_code, 409)    # نظر تکراری
        self.assertEqual(self.review(FREE, project_id, 3, "Clear client").status_code, 201)
        self.assertEqual(self.scalar("SELECT COUNT(*) FROM dbo.Reviews"), 2)
        self.assertEqual(self.scalar("SELECT RevieweeID FROM dbo.Reviews WHERE ReviewerID = %s", [self.owner]), self.freelancer)
        self.assertEqual(self.scalar("SELECT RevieweeID FROM dbo.Reviews WHERE ReviewerID = %s", [self.freelancer]), self.owner)

    def test_unrelated_users_cannot_review_or_read(self):
        project_id = self.completed_project()
        for email in (OTHER, ADMIN):
            self.assertEqual(self.review(email, project_id).status_code, 403, email)
            self.assertEqual(self.client.get(f"/api/projects/{project_id}/reviews/").status_code, 403, email)
        self.assertEqual(self.scalar("SELECT COUNT(*) FROM dbo.Reviews"), 0)

    def test_rating_validation(self):
        project_id = self.completed_project()
        for bad in (0, 6, -1, "abc", None, 4.5, True):
            res = self.review(OWNER, project_id, bad)
            self.assertEqual(res.status_code, 400, bad)
            self.assertIn("rating", res.json()["fields"])
        self.assertEqual(self.review(OWNER, project_id, 4, feedback=None).status_code, 201)   # نظر متنی اختیاری است

    def test_project_review_listing_flags(self):
        project_id = self.completed_project()
        self.login(OWNER)
        self.assertTrue(self.client.get(f"/api/projects/{project_id}/reviews/").json()["can_review"])
        self.assertIn("review", self.client.get(f"/api/projects/{project_id}/workspace/").json()["actions"])
        self.review(OWNER, project_id)
        data = self.client.get(f"/api/projects/{project_id}/reviews/").json()
        self.assertEqual((data["can_review"], data["my_review"]["rating"], len(data["results"])), (False, 5, 1))
        self.assertNotIn("review", self.client.get(f"/api/projects/{project_id}/workspace/").json()["actions"])

    def test_average_rating_and_profiles(self):
        first = self.completed_project()
        self.review(OWNER, first, 5, "Excellent")
        second = self.create_project(title="Second job")
        self.submit(second)
        self.login(OWNER)
        self.call("post", f"/api/proposals/{self.scalar('SELECT ProposalID FROM dbo.Proposals WHERE ProjectID = %s', [second])}/accept/")
        self.deliver(second)
        self.login(OWNER)
        self.call("post", f"/api/projects/{second}/approve/")
        self.review(OWNER, second, 2, "Slow")
        self.login(OTHER)
        public = self.client.get(f"/api/users/{self.freelancer}/").json()
        self.assertEqual((public["rating"]["average"], public["rating"]["count"], public["completed_as_freelancer"]), (3.5, 2, 2))
        self.assertEqual({r["feedback"] for r in public["reviews"]}, {"Excellent", "Slow"})
        self.assertEqual(public["reviews"][0]["reviewer"]["name"], "Olivia Owner")
        self.assertNotIn("email", public)                                          # ایمیل منتشر نمی‌شود
        self.login(FREE)
        own = self.client.get("/api/profile/").json()
        self.assertEqual((own["rating"]["average"], own["email"]), (3.5, "free@example.test"))   # پروفایل خودش
        self.login(OWNER)
        self.assertIsNone(self.client.get("/api/profile/").json()["rating"]["average"])           # بدون نظر دریافتی
        self.assertEqual(self.client.get(f"/api/users/{self.admin}/").status_code, 404)
        self.assertEqual(self.client.get("/api/users/9999/").status_code, 404)


# ============================================================ جستجو، فیلتر و پیشنهاد خودکار
class SearchTests(LifecycleBase):
    def setUp(self):
        super().setUp()
        self.create_project(title="Django online shop", description="Backend", budget="2000", skill_ids=[self.skills[1]])
        self.create_project(title="Logo design", description="Brand", pricing_type="Hourly", budget="30",
                            category_ids=[self.categories[1]], skill_ids=[self.skills[2]])
        self.create_project(title="Mobile app", description="Django API needed", budget="800", category_ids=[self.categories[2]])
        self.login(FREE)

    def titles(self, query):
        res = self.client.get(f"/api/projects/{query}")
        self.assertEqual(res.status_code, 200, res.content)
        return [p["title"] for p in res.json()["results"]]

    def test_filters(self):
        self.assertEqual(self.titles(f"?skill={self.skills[2]}"), ["Logo design"])
        self.assertEqual(self.titles("?pricing_type=Hourly"), ["Logo design"])
        self.assertEqual(sorted(self.titles("?pricing_type=Fixed")), ["Django online shop", "Mobile app"])
        self.assertEqual(self.titles("?min_budget=500&max_budget=1000"), ["Mobile app"])
        self.assertEqual(self.titles("?min_budget=100"), ["Mobile app", "Django online shop"])   # جدیدترین اول
        self.assertEqual(self.titles(f"?q=django&category={self.categories[2]}"), ["Mobile app"])  # ترکیب فیلترها

    def test_sorting(self):
        self.assertEqual(self.titles("?sort=budget_desc"), ["Django online shop", "Mobile app", "Logo design"])
        self.assertEqual(self.titles("?sort=budget_asc"), ["Logo design", "Mobile app", "Django online shop"])
        self.assertEqual(self.titles("?sort=oldest"), ["Django online shop", "Logo design", "Mobile app"])
        self.assertEqual(self.titles("?sort=newest"), ["Mobile app", "Logo design", "Django online shop"])

    def test_invalid_filters_are_400(self):
        for query in ("?skill=x", "?pricing_type=Weekly", "?min_budget=abc", "?max_budget=NaN", "?max_budget=99999999999999", "?min_budget=-1",
                      "?sort=random", "?category=x"):
            self.assertEqual(self.client.get(f"/api/projects/{query}").status_code, 400, query)

    def test_suggestions(self):
        data = self.client.get("/api/search/suggestions/?q=dja").json()
        self.assertEqual([p["title"] for p in data["projects"]], ["Django online shop"])      # شروع با query اول می‌آید
        self.assertEqual([s["name"] for s in data["skills"]], ["Django"])
        self.assertEqual(self.client.get("/api/search/suggestions/?q=sign").json()["categories"][0]["name"], "Design")
        self.create_project(title="Open source help")
        self.login(FREE)
        self.assertEqual([p["title"] for p in self.client.get("/api/search/suggestions/?q=o").json()["projects"]],
                         ["Open source help", "Django online shop", "Logo design", "Mobile app"])  # اول شروع با o، بعد بقیه الفبایی
        empty = self.client.get("/api/search/suggestions/?q=").json()
        self.assertEqual(empty, {"projects": [], "skills": [], "categories": []})
        self.assertEqual(self.client.get("/api/search/suggestions/?q=%25").json()["projects"], [])
        self.create_project(publish=False, title="Django secret draft")
        self.login(FREE)
        self.assertNotIn("Django secret draft", [p["title"] for p in self.client.get("/api/search/suggestions/?q=django").json()["projects"]])

    def test_new_endpoints_require_login(self):
        self.client.post("/api/auth/logout/")
        for url in ("/api/search/suggestions/?q=a", "/api/my/workspaces/", "/api/my/unread/", "/api/users/1/", "/api/projects/1/workspace/"):
            self.assertEqual(self.client.get(url).status_code, 401, url)
