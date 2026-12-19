"""
فضای کاری پروژه و چرخه‌ی حیات پس از پذیرش پیشنهاد:
دسترسی طرفین، تحویل کار، تأیید یا درخواست اصلاح، لغو پروژه و فهرست فضاهای کاری من.
ساختار فایل: چرخه‌ی حیات ← دسترسی و داده ← ویوها.
"""
from urllib.parse import urlparse

from django.db import transaction

from .common import ApiError, Form, endpoint, execute, fetch_all, fetch_one, insert, money_str, read_json, require_regular_user
from .notifications import notify
from .projects import get_owned_project, get_project_or_404, load_tags, project_json, project_response

# ============================================================ چرخه‌ی حیات پروژه
# هر وضعیت فقط به وضعیت‌های فهرست‌شده می‌تواند برود (Draft→Open در projects.py و Open→In Progress در proposals.py انجام می‌شود)
TRANSITIONS = {
    "Draft": ("Open", "Cancelled"),
    "Open": ("In Progress", "Cancelled"),
    "In Progress": ("Submitted",),
    "Submitted": ("Completed", "Requested Revision"),
    "Requested Revision": ("Submitted",),
    "Completed": (),   # پایانی: دیگر ویرایش، تحویل یا پیشنهاد ندارد
    "Cancelled": (),
}
DELIVERABLE_STATUSES = ("In Progress", "Requested Revision")  # فقط در این وضعیت‌ها تحویل کار مجاز است


def transition_project(project_id, current, new):
    """وضعیت پروژه را از current به new می‌برد؛ اگر چرخه‌ی حیات اجازه ندهد یا وضعیت در همین لحظه عوض شده باشد، ۴۰۹."""
    if new not in TRANSITIONS[current]:
        raise ApiError(409, f"تغییر وضعیت پروژه از «{current}» به «{new}» مجاز نیست.")
    changed = execute(
        "UPDATE dbo.Projects SET ProjectStatus = %s, UpdatedAt = SYSDATETIME() WHERE ProjectID = %s AND ProjectStatus = %s",
        [new, project_id, current],
    )
    if not changed:
        raise ApiError(409, "وضعیت پروژه در همین لحظه تغییر کرد.")


# ============================================================ دسترسی و داده
def load_workspace_access(request, project_id):
    """
    فقط کارفرمای مالک و فریلنسر منتخب اجازه دارند. خروجی: (پروژه, پیشنهاد پذیرفته‌شده, نقش).
    نقش یکی از "client" یا "freelancer" است. برای بقیه (از جمله ادمین) ۴۰۳.
    """
    project = get_project_or_404(project_id)
    user_id = request.user.pk
    is_owner = project["EmployerID"] == user_id
    if project["ProjectStatus"] == "Draft" and not is_owner:
        raise ApiError(404, "پروژه یافت نشد.")
    accepted = fetch_one(
        """SELECT ProposalID, FreelancerID, ProposedAmount, EstimatedHours, EstimatedDurationDays
           FROM dbo.Proposals WHERE ProjectID = %s AND ProposalStatus = 'Accepted'""",
        [project_id],
    )
    if is_owner:
        role = "client"
    elif accepted and accepted["FreelancerID"] == user_id:
        role = "freelancer"
    else:
        raise ApiError(403, "فقط کارفرمای پروژه و فریلنسر منتخب به فضای کاری دسترسی دارند.")
    if accepted is None:
        raise ApiError(409, "هنوز پیشنهادی برای این پروژه پذیرفته نشده است.")
    return project, accepted, role


def accepted_freelancer(project_id):
    """شناسه‌ی فریلنسر منتخب پروژه."""
    return fetch_one("SELECT FreelancerID FROM dbo.Proposals WHERE ProjectID = %s AND ProposalStatus = 'Accepted'", [project_id])["FreelancerID"]


def submission_json(row):
    return {
        "id": row["SubmissionID"],
        "version": row["VersionNumber"],
        "description": row["Description"],
        "result_url": row["ResultURL"],
        "status": row["SubmissionStatus"],  # Pending Review / Approved / Revision Requested
        "submitted_at": row["SubmittedAt"],
        "reviewed_at": row["ReviewedAt"],
        "review_note": row["ReviewNote"],   # توضیحات کارفرما هنگام درخواست اصلاح
    }


def load_submissions(project_id):
    rows = fetch_all("SELECT * FROM dbo.ProjectSubmissions WHERE ProjectID = %s ORDER BY VersionNumber", [project_id])
    return [submission_json(row) for row in rows]


def unread_by_project(user_id):
    """تعداد پیام‌های خوانده‌نشده‌ی کاربر به تفکیک پروژه ({project_id: count})."""
    rows = fetch_all(
        """SELECT m.ProjectID, COUNT(*) AS Unread
           FROM dbo.ProjectMessages m
           JOIN dbo.Projects p ON p.ProjectID = m.ProjectID
           LEFT JOIN dbo.Proposals pr ON pr.ProjectID = p.ProjectID AND pr.ProposalStatus = 'Accepted'
           WHERE m.ReadAt IS NULL AND m.SenderID <> %s AND (p.EmployerID = %s OR pr.FreelancerID = %s)
           GROUP BY m.ProjectID""",
        [user_id, user_id, user_id],
    )
    return {row["ProjectID"]: row["Unread"] for row in rows}


def is_valid_url(value):
    parsed = urlparse(value)
    return parsed.scheme in ("http", "https") and bool(parsed.netloc) and " " not in value


def available_actions(role, status, has_reviewed):
    """عملیاتی که این نقش در این وضعیت می‌تواند انجام بدهد (فرانت فقط همین‌ها را نشان می‌دهد؛ بک‌اند خودش دوباره چک می‌کند)."""
    actions = ["send_message"]
    if role == "freelancer" and status in DELIVERABLE_STATUSES:
        actions.append("submit_work")
    if role == "client" and status == "Submitted":
        actions += ["approve", "request_revision"]
    if status == "Completed" and not has_reviewed:
        actions.append("review")
    return actions


# ============================================================ ویوها
@endpoint("GET")
def workspace(request, project_id):
    """GET /api/projects/<id>/workspace/ ← فضای کاری (فقط کارفرمای مالک و فریلنسر منتخب)."""
    require_regular_user(request)
    project, accepted, role = load_workspace_access(request, project_id)
    user_id = request.user.pk
    freelancer = fetch_one(
        """SELECT u.UserID, u.FirstName, u.LastName, up.ProfessionalTitle
           FROM dbo.Users u LEFT JOIN dbo.UserProfiles up ON up.UserID = u.UserID WHERE u.UserID = %s""",
        [accepted["FreelancerID"]],
    )
    has_reviewed = fetch_one("SELECT 1 AS found FROM dbo.Reviews WHERE ProjectID = %s AND ReviewerID = %s", [project_id, user_id]) is not None
    status = project["ProjectStatus"]
    return {
        "project": project_json(project, load_tags([project_id])[project_id], user_id),
        "client": {"id": project["EmployerID"], "name": f"{project['FirstName']} {project['LastName']}".strip()},
        "freelancer": {"id": freelancer["UserID"], "name": f"{freelancer['FirstName']} {freelancer['LastName']}".strip(),
                       "professional_title": freelancer["ProfessionalTitle"]},
        "agreement": {  # مبلغ (Fixed) یا نرخ ساعتی (Hourly) توافق‌شده و زمان تخمینی
            "pricing_type": project["PricingType"],
            "amount": money_str(accepted["ProposedAmount"]),
            "estimated_days": accepted["EstimatedDurationDays"],
            "estimated_hours": money_str(accepted["EstimatedHours"]),
        },
        "status": status,
        "my_role": role,
        "actions": available_actions(role, status, has_reviewed),
        "unread_messages": unread_by_project(user_id).get(project_id, 0),
        "submissions": load_submissions(project_id),  # تاریخچه‌ی تحویل‌ها و درخواست‌های اصلاح
    }


@endpoint("GET")
def my_workspaces(request):
    """GET /api/my/workspaces/ ← پروژه‌هایی که کاربر در آن‌ها کارفرما یا فریلنسر منتخب است."""
    require_regular_user(request)
    user_id = request.user.pk
    rows = fetch_all(
        """SELECT p.ProjectID, p.Title, p.ProjectStatus, p.PricingType, p.EmployerID, p.UpdatedAt, pr.FreelancerID, pr.ProposedAmount,
                  eu.FirstName AS EmployerFirst, eu.LastName AS EmployerLast, fu.FirstName AS FreelancerFirst, fu.LastName AS FreelancerLast
           FROM dbo.Projects p
           JOIN dbo.Proposals pr ON pr.ProjectID = p.ProjectID AND pr.ProposalStatus = 'Accepted'
           JOIN dbo.Users eu ON eu.UserID = p.EmployerID
           JOIN dbo.Users fu ON fu.UserID = pr.FreelancerID
           WHERE p.EmployerID = %s OR pr.FreelancerID = %s
           ORDER BY p.UpdatedAt DESC, p.ProjectID DESC""",
        [user_id, user_id],
    )
    unread = unread_by_project(user_id)
    results = []
    for row in rows:
        is_client = row["EmployerID"] == user_id
        other = (row["FreelancerFirst"], row["FreelancerLast"]) if is_client else (row["EmployerFirst"], row["EmployerLast"])
        results.append({
            "project_id": row["ProjectID"],
            "title": row["Title"],
            "status": row["ProjectStatus"],
            "my_role": "client" if is_client else "freelancer",
            "other_party": f"{other[0]} {other[1]}".strip(),
            "agreed_amount": money_str(row["ProposedAmount"]),
            "pricing_type": row["PricingType"],
            "unread_messages": unread.get(row["ProjectID"], 0),
        })
    return {"results": results}


@endpoint("POST")
def submit_work(request, project_id):
    """POST /api/projects/<id>/submissions/ ← تحویل (یا تحویل مجدد) کار توسط فریلنسر منتخب."""
    require_regular_user(request)
    project, _, role = load_workspace_access(request, project_id)
    if role != "freelancer":
        raise ApiError(403, "فقط فریلنسر منتخب می‌تواند نتیجه‌ی کار را تحویل دهد.")
    if project["ProjectStatus"] not in DELIVERABLE_STATUSES:
        raise ApiError(409, "در وضعیت فعلی پروژه امکان تحویل کار وجود ندارد.")

    form = Form(read_json(request))
    description = form.text("description", "توضیحات کار انجام‌شده", 4000)
    result_url = form.text("result_url", "لینک نتیجه‌ی کار", 2048)
    if result_url and not is_valid_url(result_url):
        form.errors.setdefault("result_url", "لینک باید معتبر باشد و با http:// یا https:// شروع شود.")
    form.check()

    with transaction.atomic():  # تغییر وضعیت پروژه و ثبت تحویل یا هر دو انجام می‌شوند یا هیچ‌کدام
        transition_project(project_id, project["ProjectStatus"], "Submitted")
        version = fetch_one("SELECT COALESCE(MAX(VersionNumber), 0) + 1 AS NextVersion FROM dbo.ProjectSubmissions WHERE ProjectID = %s", [project_id])["NextVersion"]
        submission_id = insert(
            "INSERT INTO dbo.ProjectSubmissions (ProjectID, VersionNumber, Description, ResultURL, SubmissionStatus) VALUES (%s, %s, %s, %s, 'Pending Review')",
            [project_id, version, description, result_url],
        )
        notify(project["EmployerID"], "work_submitted", project_id, project["Title"])
    submission = fetch_one("SELECT * FROM dbo.ProjectSubmissions WHERE SubmissionID = %s", [submission_id])
    return {"message": "نتیجه‌ی کار برای کارفرما ارسال شد.", "submission": submission_json(submission)}, 201


def decide_submission(project_id, decision, note):
    """تحویل در انتظار بررسی این پروژه را Approved یا Revision Requested می‌کند."""
    changed = execute(
        """UPDATE dbo.ProjectSubmissions SET SubmissionStatus = %s, ReviewedAt = SYSDATETIME(), ReviewNote = %s
           WHERE ProjectID = %s AND SubmissionStatus = 'Pending Review'""",
        [decision, note, project_id],
    )
    if not changed:
        raise ApiError(409, "تحویل در انتظار بررسی برای این پروژه وجود ندارد.")


@endpoint("POST")
def approve_work(request, project_id):
    """POST /api/projects/<id>/approve/ ← تأیید نهایی توسط کارفرما؛ پروژه Completed می‌شود."""
    require_regular_user(request)
    project = get_owned_project(request, project_id)
    if project["ProjectStatus"] != "Submitted":
        raise ApiError(409, "فقط پروژه‌ی تحویل‌داده‌شده قابل تأیید است.")
    with transaction.atomic():
        transition_project(project_id, "Submitted", "Completed")
        decide_submission(project_id, "Approved", None)
        notify(accepted_freelancer(project_id), "project_completed", project_id, project["Title"])
    return {"message": "پروژه با موفقیت تکمیل شد.", "project": project_response(project_id, request.user.pk)}


@endpoint("POST")
def request_revision(request, project_id):
    """POST /api/projects/<id>/request-revision/ ← درخواست اصلاح همراه با توضیحات (بدنه: {"note": "..."})."""
    require_regular_user(request)
    project = get_owned_project(request, project_id)
    if project["ProjectStatus"] != "Submitted":
        raise ApiError(409, "فقط پروژه‌ی تحویل‌داده‌شده قابل درخواست اصلاح است.")
    form = Form(read_json(request))
    note = form.text("note", "توضیحات اصلاح", 2000)
    form.check()
    with transaction.atomic():
        transition_project(project_id, "Submitted", "Requested Revision")
        decide_submission(project_id, "Revision Requested", note)
        notify(accepted_freelancer(project_id), "revision_requested", project_id, project["Title"])
    return {"message": "درخواست اصلاح برای فریلنسر ثبت شد.", "project": project_response(project_id, request.user.pk)}


@endpoint("POST")
def cancel_project(request, project_id):
    """POST /api/projects/<id>/cancel/ ← لغو پروژه‌ی Draft یا Open توسط مالک (پیشنهادهای Pending رد می‌شوند)."""
    require_regular_user(request)
    project = get_owned_project(request, project_id)
    if project["ProjectStatus"] not in ("Draft", "Open"):
        raise ApiError(409, "فقط پروژه‌ی پیش‌نویس یا باز قابل لغو است.")
    with transaction.atomic():
        transition_project(project_id, project["ProjectStatus"], "Cancelled")
        execute("UPDATE dbo.Proposals SET ProposalStatus = 'Rejected' WHERE ProjectID = %s AND ProposalStatus = 'Pending'", [project_id])
    return {"message": "پروژه لغو شد.", "project": project_response(project_id, request.user.pk)}
