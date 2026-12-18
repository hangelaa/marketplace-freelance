"""
اعلان‌های درون‌برنامه‌ای (قابلیت تکمیلی ۷.۱): ساخت اعلان برای رویدادهای پروژه، فهرست، تعداد خوانده‌نشده و علامت‌زدن خوانده‌شده.
ساختار فایل: ساخت اعلان (برای بقیه‌ی ماژول‌ها) ← ویوها.
"""
from .common import ApiError, Form, endpoint, execute, fetch_all, fetch_one, insert, paginate, read_json, require_regular_user
from .realtime import push

# نوع اعلان ← عنوان پیش‌فرض (متن فارسی برای نمایش)
KINDS = {
    "proposal_received": "پیشنهاد جدید دریافت شد",
    "proposal_accepted": "پیشنهاد شما پذیرفته شد",
    "proposal_rejected": "پیشنهاد شما رد شد",
    "message_received": "پیام جدید در گفتگوی پروژه",
    "work_submitted": "نتیجه‌ی کار تحویل داده شد",
    "revision_requested": "درخواست اصلاح ثبت شد",
    "project_completed": "پروژه تکمیل شد",
    "review_received": "نظر و امتیاز جدید دریافت کردید",
}
DEFAULT_LIMIT, MAX_LIMIT = 30, 100


# ============================================================ ساخت اعلان (از ویوهای دیگر صدا زده می‌شود)
def notify(user_id, kind, project_id=None, project_title=None):
    """یک اعلان برای کاربر می‌سازد. داخل تراکنش همان عملیات صدا زده شود تا با آن یکجا ذخیره یا لغو شود."""
    if kind not in KINDS:
        raise ValueError(f"unknown notification kind: {kind}")
    notification_id = insert(
        "INSERT INTO dbo.Notifications (UserID, Kind, Title, ProjectID, ProjectTitle) VALUES (%s, %s, %s, %s, %s)",
        [user_id, kind, KINDS[kind], project_id, (project_title or "")[:200] or None],
    )
    row = fetch_one("SELECT * FROM dbo.Notifications WHERE NotificationID = %s", [notification_id])
    push(user_id, {"type": "notification.new", "notification": notification_json(row)})


def notify_message(user_id, project_id, project_title):
    """برای پیام جدید فقط اگر اعلان پیام خوانده‌نشده‌ای برای همین پروژه نباشد (جلوگیری از سیل اعلان)."""
    exists = fetch_one(
        "SELECT 1 AS found FROM dbo.Notifications WHERE UserID = %s AND ProjectID = %s AND Kind = 'message_received' AND ReadAt IS NULL",
        [user_id, project_id],
    )
    if not exists:
        notify(user_id, "message_received", project_id, project_title)


def notification_json(row):
    return {
        "id": row["NotificationID"],
        "kind": row["Kind"],
        "title": row["Title"],
        "project": {"id": row["ProjectID"], "title": row["ProjectTitle"]} if row["ProjectID"] else None,
        "created_at": row["CreatedAt"],
        "read_at": row["ReadAt"],
    }


def unread_count(user_id):
    return fetch_one("SELECT COUNT(*) AS total FROM dbo.Notifications WHERE UserID = %s AND ReadAt IS NULL", [user_id])["total"]


# ============================================================ ویوها
@endpoint("GET")
def my_notifications(request):
    """GET /api/my/notifications/?unread=1&limit=30 ← آخرین اعلان‌های من و تعداد خوانده‌نشده‌ها."""
    require_regular_user(request)
    user_id = request.user.pk
    try:
        limit = min(max(1, int(request.GET.get("limit", DEFAULT_LIMIT))), MAX_LIMIT)
    except ValueError:
        raise ApiError(400, "پارامتر نامعتبر است.")
    where = "WHERE UserID = %s" + (" AND ReadAt IS NULL" if request.GET.get("unread") == "1" else "")
    sql, params = paginate(f"SELECT * FROM dbo.Notifications {where} ORDER BY NotificationID DESC", [user_id], 1, limit)
    return {"results": [notification_json(row) for row in fetch_all(sql, params)], "unread_count": unread_count(user_id)}


@endpoint("POST")
def mark_read(request):
    """POST /api/my/notifications/read/ ← بدنه: {"ids": [1, 2]} یا {"all": true}. فقط اعلان‌های خود کاربر تغییر می‌کنند."""
    require_regular_user(request)
    user_id = request.user.pk
    data = read_json(request)
    if data.get("all") is True:
        execute("UPDATE dbo.Notifications SET ReadAt = SYSDATETIME() WHERE UserID = %s AND ReadAt IS NULL", [user_id])
    else:
        form = Form(data)
        ids = form.id_list("ids", "اعلان‌ها")
        if not ids:
            form.errors.setdefault("ids", "حداقل یک اعلان انتخاب کنید.")
        form.check()
        marks = ", ".join(["%s"] * len(ids))
        execute(
            f"UPDATE dbo.Notifications SET ReadAt = SYSDATETIME() WHERE UserID = %s AND ReadAt IS NULL AND NotificationID IN ({marks})",
            [user_id, *ids],
        )
    count = unread_count(user_id)
    push(user_id, {"type": "notification.read", "unread_count": count})  # تب‌های دیگر همین کاربر
    return {"unread_count": count}
