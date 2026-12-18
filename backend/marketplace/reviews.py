"""
امتیازدهی و ثبت نظر پس از تکمیل پروژه، و محاسبه‌ی میانگین امتیاز و اعتبار کاربران (برای پروفایل).
ساختار فایل: داده‌ی اعتبار کاربر ← ویوهای نظرات پروژه.
"""
from django.db import IntegrityError, transaction

from .common import ApiError, Form, endpoint, fetch_all, fetch_one, insert, read_json, require_regular_user
from .notifications import notify
from .workspace import load_workspace_access


# ============================================================ اعتبار کاربر (در پروفایل نمایش داده می‌شود)
def review_json(row):
    return {
        "id": row["ReviewID"],
        "project": {"id": row["ProjectID"], "title": row["ProjectTitle"]},
        "reviewer": {"id": row["ReviewerID"], "name": f"{row['ReviewerFirst']} {row['ReviewerLast']}".strip()},
        "rating": row["Rating"],
        "feedback": row["Feedback"],
        "created_at": row["CreatedAt"],
    }


REVIEW_SELECT = """
    SELECT r.ReviewID, r.ProjectID, r.ReviewerID, r.RevieweeID, r.Rating, r.Feedback, r.CreatedAt,
           p.Title AS ProjectTitle, u.FirstName AS ReviewerFirst, u.LastName AS ReviewerLast
    FROM dbo.Reviews r
    JOIN dbo.Projects p ON p.ProjectID = r.ProjectID
    JOIN dbo.Users u ON u.UserID = r.ReviewerID
"""


def reputation(user_id, limit=20):
    """میانگین و تعداد امتیازها، آخرین نظرات دریافتی و تعداد پروژه‌های تکمیل‌شده‌ی کاربر."""
    summary = fetch_one("SELECT AVG(CAST(Rating AS FLOAT)) AS Average, COUNT(*) AS Total FROM dbo.Reviews WHERE RevieweeID = %s", [user_id])
    received = fetch_all(f"{REVIEW_SELECT} WHERE r.RevieweeID = %s ORDER BY r.CreatedAt DESC, r.ReviewID DESC", [user_id])[:limit]
    as_freelancer = fetch_one(
        """SELECT COUNT(*) AS total FROM dbo.Projects p
           JOIN dbo.Proposals pr ON pr.ProjectID = p.ProjectID AND pr.ProposalStatus = 'Accepted'
           WHERE p.ProjectStatus = 'Completed' AND pr.FreelancerID = %s""", [user_id])["total"]
    as_client = fetch_one("SELECT COUNT(*) AS total FROM dbo.Projects WHERE ProjectStatus = 'Completed' AND EmployerID = %s", [user_id])["total"]
    return {
        "rating": {"average": round(summary["Average"], 2) if summary["Total"] else None, "count": summary["Total"]},
        "reviews": [review_json(row) for row in received],
        "completed_as_freelancer": as_freelancer,
        "completed_as_client": as_client,
    }


# ============================================================ ویوها
@endpoint("GET", "POST")
def project_reviews(request, project_id):
    """GET = نظرات این پروژه، POST = ثبت نظر و امتیاز (فقط طرفین پروژه‌ی تکمیل‌شده)."""
    require_regular_user(request)
    project, accepted, role = load_workspace_access(request, project_id)
    if request.method == "POST":
        return submit_review(request, project, accepted, role)

    user_id = request.user.pk
    rows = fetch_all(f"{REVIEW_SELECT} WHERE r.ProjectID = %s ORDER BY r.ReviewID", [project_id])
    mine = next((row for row in rows if row["ReviewerID"] == user_id), None)
    return {
        "results": [review_json(row) for row in rows],
        "my_review": review_json(mine) if mine else None,
        "can_review": project["ProjectStatus"] == "Completed" and mine is None,
    }


def submit_review(request, project, accepted, role):
    """POST /api/projects/<id>/reviews/ ← بدنه: {"rating": 1..5, "feedback": "..."}"""
    if project["ProjectStatus"] != "Completed":
        raise ApiError(409, "امتیازدهی فقط پس از تکمیل پروژه ممکن است.")
    form = Form(read_json(request))
    rating = form.positive_int("rating", "امتیاز")
    feedback = form.text("feedback", "نظر", 2000, required=False)
    if rating is not None and rating > 5:
        form.errors.setdefault("rating", "امتیاز باید عددی بین ۱ تا ۵ باشد.")
    form.check()

    user_id = request.user.pk
    if fetch_one("SELECT 1 AS found FROM dbo.Reviews WHERE ProjectID = %s AND ReviewerID = %s", [project["ProjectID"], user_id]):
        raise ApiError(409, "شما قبلاً برای این پروژه نظر ثبت کرده‌اید.")
    reviewee_id = accepted["FreelancerID"] if role == "client" else project["EmployerID"]  # طرف مقابل
    try:
        with transaction.atomic():
            review_id = insert(
                "INSERT INTO dbo.Reviews (ProjectID, ReviewerID, RevieweeID, Rating, Feedback) VALUES (%s, %s, %s, %s, %s)",
                [project["ProjectID"], user_id, reviewee_id, rating, feedback],
            )
            notify(reviewee_id, "review_received", project["ProjectID"], project["Title"])
    except IntegrityError:  # دو ثبت همزمان: قید UNIQUE دیتابیس دومی را رد می‌کند
        raise ApiError(409, "شما قبلاً برای این پروژه نظر ثبت کرده‌اید.")
    row = fetch_one(f"{REVIEW_SELECT} WHERE r.ReviewID = %s", [review_id])
    return {"message": "نظر و امتیاز شما ثبت شد.", "review": review_json(row)}, 201
