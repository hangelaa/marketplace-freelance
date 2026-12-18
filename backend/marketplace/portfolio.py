"""
پروفایل حرفه‌ای (قابلیت تکمیلی ۷.۲): نمونه‌کارها (UserPortfolios) و گواهی‌نامه‌ها (UserCertificates).
هر کاربر فقط موارد خودش را اضافه یا حذف می‌کند؛ نمایش عمومی از طریق پروفایل (profile.py) انجام می‌شود.
"""
from .common import ApiError, Form, endpoint, execute, fetch_all, fetch_one, insert, read_json, require_regular_user
from .workspace import is_valid_url

MAX_ITEMS = 30  # سقف موارد هر بخش برای هر کاربر


def portfolio_json(row):
    return {"id": row["PortfolioID"], "title": row["Title"], "description": row["Description"],
            "url": row["PortfolioURL"], "created_at": row["CreatedAt"]}


def certificate_json(row):
    return {"id": row["CertificateID"], "title": row["Title"], "issuer": row["Issuer"],
            "issue_date": row["IssueDate"], "url": row["CertificateURL"], "created_at": row["CreatedAt"]}


def load_portfolio(user_id):
    rows = fetch_all("SELECT * FROM dbo.UserPortfolios WHERE UserID = %s ORDER BY PortfolioID DESC", [user_id])
    return [portfolio_json(row) for row in rows]


def load_certificates(user_id):
    rows = fetch_all("SELECT * FROM dbo.UserCertificates WHERE UserID = %s ORDER BY CertificateID DESC", [user_id])
    return [certificate_json(row) for row in rows]


def optional_url(form, name, label):
    value = form.text(name, label, 2048, required=False)
    if value and not is_valid_url(value):
        form.errors.setdefault(name, "لینک باید معتبر باشد و با http:// یا https:// شروع شود.")
    return value


def check_limit(table, user_id):
    if fetch_one(f"SELECT COUNT(*) AS total FROM {table} WHERE UserID = %s", [user_id])["total"] >= MAX_ITEMS:
        raise ApiError(409, f"حداکثر {MAX_ITEMS} مورد در این بخش قابل ثبت است.")


# ============================================================ ویوها
@endpoint("POST")
def add_portfolio(request):
    """POST /api/profile/portfolio/ ← بدنه: {"title", "description", "url"}"""
    require_regular_user(request)
    form = Form(read_json(request))
    title = form.text("title", "عنوان نمونه‌کار", 200)
    description = form.text("description", "توضیحات", 4000, required=False)
    url = optional_url(form, "url", "لینک نمونه‌کار")
    form.check()
    user_id = request.user.pk
    check_limit("dbo.UserPortfolios", user_id)
    item_id = insert("INSERT INTO dbo.UserPortfolios (UserID, Title, Description, PortfolioURL) VALUES (%s, %s, %s, %s)",
                     [user_id, title, description, url])
    return {"item": portfolio_json(fetch_one("SELECT * FROM dbo.UserPortfolios WHERE PortfolioID = %s", [item_id]))}, 201


@endpoint("POST")
def add_certificate(request):
    """POST /api/profile/certificates/ ← بدنه: {"title", "issuer", "issue_date" (YYYY-MM-DD), "url"}"""
    require_regular_user(request)
    form = Form(read_json(request))
    title = form.text("title", "عنوان گواهی‌نامه", 200)
    issuer = form.text("issuer", "صادرکننده", 200, required=False)
    issue_date = form.past_date("issue_date", "تاریخ صدور")
    url = optional_url(form, "url", "لینک گواهی‌نامه")
    form.check()
    user_id = request.user.pk
    check_limit("dbo.UserCertificates", user_id)
    item_id = insert("INSERT INTO dbo.UserCertificates (UserID, Title, Issuer, IssueDate, CertificateURL) VALUES (%s, %s, %s, %s, %s)",
                     [user_id, title, issuer, issue_date, url])
    return {"item": certificate_json(fetch_one("SELECT * FROM dbo.UserCertificates WHERE CertificateID = %s", [item_id]))}, 201


def _delete_own(request, table, id_column, item_id):
    require_regular_user(request)
    if not execute(f"DELETE FROM {table} WHERE {id_column} = %s AND UserID = %s", [item_id, request.user.pk]):
        raise ApiError(404, "مورد یافت نشد.")  # مورد دیگران هم «یافت نشد» است تا وجودش لو نرود
    return {"message": "حذف شد."}


@endpoint("POST")
def delete_portfolio(request, item_id):
    """POST /api/profile/portfolio/<id>/delete/"""
    return _delete_own(request, "dbo.UserPortfolios", "PortfolioID", item_id)


@endpoint("POST")
def delete_certificate(request, item_id):
    """POST /api/profile/certificates/<id>/delete/"""
    return _delete_own(request, "dbo.UserCertificates", "CertificateID", item_id)
