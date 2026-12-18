"""
پیام‌رسانی داخل فضای کاری پروژه: ارسال، تاریخچه، خوانده/خوانده‌نشده و تعداد پیام‌های خوانده‌نشده.
هر گفتگو به یک پروژه وابسته است و فقط کارفرمای مالک و فریلنسر منتخب به آن دسترسی دارند.
"""
from django.db import transaction

from .common import ApiError, Form, endpoint, execute, fetch_all, fetch_one, insert, paginate, read_json, require_regular_user
from .notifications import notify_message, unread_count
from .realtime import push
from .workspace import load_workspace_access, unread_by_project

DEFAULT_LIMIT, MAX_LIMIT = 100, 200


def message_json(row, viewer_id):
    return {
        "id": row["MessageID"],
        "body": row["Body"],
        "sender": {"id": row["SenderID"], "name": f"{row['FirstName']} {row['LastName']}".strip()},
        "is_mine": row["SenderID"] == viewer_id,
        "sent_at": row["SentAt"],
        "read_at": row["ReadAt"],  # null یعنی طرف مقابل هنوز نخوانده است
    }


MESSAGE_SELECT = """
    SELECT m.MessageID, m.SenderID, m.Body, m.SentAt, m.ReadAt, u.FirstName, u.LastName
    FROM dbo.ProjectMessages m JOIN dbo.Users u ON u.UserID = m.SenderID
    WHERE m.ProjectID = %s
"""


@endpoint("GET", "POST")
def project_messages(request, project_id):
    """GET = تاریخچه‌ی گفتگو (و علامت‌زدن پیام‌های طرف مقابل به‌عنوان خوانده)، POST = ارسال پیام."""
    require_regular_user(request)
    project, accepted, role = load_workspace_access(request, project_id)  # فقط طرفین پروژه
    other = accepted["FreelancerID"] if role == "client" else project["EmployerID"]  # طرف مقابل گفتگو
    if request.method == "POST":
        return send_message(request, project_id, other, project["Title"])
    return list_messages(request, project_id, other)


def list_messages(request, project_id, other_id):
    """
    GET /api/projects/<id>/messages/?after_id=<شناسه>&limit=100
    بدون after_id: آخرین پیام‌ها. با after_id: فقط پیام‌های جدیدتر (برای به‌روزرسانی دوره‌ای صفحه).
    """
    user_id = request.user.pk
    try:
        limit = min(max(1, int(request.GET.get("limit", DEFAULT_LIMIT))), MAX_LIMIT)
        after_id = int(request.GET["after_id"]) if request.GET.get("after_id") else None
    except ValueError:
        raise ApiError(400, "پارامتر نامعتبر است.")

    if after_id is None:
        sql, params = paginate(f"{MESSAGE_SELECT} ORDER BY m.MessageID DESC", [project_id], 1, limit)
        rows = list(reversed(fetch_all(sql, params)))  # آخرین پیام‌ها، به ترتیب قدیمی به جدید
    else:
        sql, params = paginate(f"{MESSAGE_SELECT} AND m.MessageID > %s ORDER BY m.MessageID ASC", [project_id, after_id], 1, limit)
        rows = fetch_all(sql, params)

    # پیام‌های طرف مقابل که الان دیده شدند، خوانده می‌شوند (پاسخ همین درخواست هنوز وضعیت قبلی را نشان می‌دهد)
    marked = execute(
        "UPDATE dbo.ProjectMessages SET ReadAt = SYSDATETIME() WHERE ProjectID = %s AND SenderID <> %s AND ReadAt IS NULL",
        [project_id, user_id],
    )
    if marked:  # رسید خواندن برای فرستنده (طرف مقابل) و به‌روزرسانی شمارنده‌ی تب‌های دیگر خود کاربر
        push(other_id, {"type": "message.read", "project_id": project_id})
        push(user_id, {"type": "unread.changed"})
    cleared = execute(  # اعلان «پیام جدید» همین پروژه هم با دیدن گفتگو خوانده می‌شود
        "UPDATE dbo.Notifications SET ReadAt = SYSDATETIME() WHERE UserID = %s AND ProjectID = %s AND Kind = 'message_received' AND ReadAt IS NULL",
        [user_id, project_id],
    )
    if cleared:
        push(user_id, {"type": "notification.read", "unread_count": unread_count(user_id)})
    return {"results": [message_json(row, user_id) for row in rows], "marked_read": marked}


def send_message(request, project_id, recipient_id, project_title):
    """POST /api/projects/<id>/messages/ ← بدنه: {"body": "..."}"""
    form = Form(read_json(request))
    body = form.text("body", "متن پیام", 2000)
    form.check()
    with transaction.atomic():
        message_id = insert("INSERT INTO dbo.ProjectMessages (ProjectID, SenderID, Body) VALUES (%s, %s, %s)", [project_id, request.user.pk, body])
        notify_message(recipient_id, project_id, project_title)
    row = fetch_one(f"{MESSAGE_SELECT} AND m.MessageID = %s", [project_id, message_id])
    for viewer in (recipient_id, request.user.pk):  # هر طرف نسخه‌ی مخصوص خودش (is_mine) را می‌گیرد
        push(viewer, {"type": "message.new", "project_id": project_id, "message": message_json(row, viewer)})
    return {"message": message_json(row, request.user.pk)}, 201


@endpoint("GET")
def my_unread(request):
    """GET /api/my/unread/ ← تعداد کل پیام‌های خوانده‌نشده (برای نشان کنار منو) و تفکیک هر پروژه."""
    require_regular_user(request)
    counts = unread_by_project(request.user.pk)
    return {"total": sum(counts.values()), "projects": [{"project_id": pid, "unread": n} for pid, n in counts.items()]}
