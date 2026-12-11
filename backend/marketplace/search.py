"""پیشنهاد خودکار (Autocomplete) برای کادر جستجو: عنوان پروژه‌های باز، مهارت‌ها و دسته‌بندی‌ها."""
from .common import endpoint, escape_like, fetch_all, paginate

SUGGESTION_LIMIT = 5


def _suggest(table, id_column, text_column, extra_where, query):
    """حداکثر ۵ مورد که متنشان شامل query است؛ مواردی که با query شروع می‌شوند اول می‌آیند."""
    contains, prefix = f"%{escape_like(query)}%", f"{escape_like(query)}%"
    sql = (
        f"SELECT {id_column} AS id, {text_column} AS text FROM {table} "
        f"WHERE {text_column} LIKE %s ESCAPE '\\' {extra_where} "
        f"ORDER BY CASE WHEN {text_column} LIKE %s ESCAPE '\\' THEN 0 ELSE 1 END, {text_column}"
    )
    sql, params = paginate(sql, [contains, prefix], 1, SUGGESTION_LIMIT)
    return fetch_all(sql, params)


@endpoint("GET")
def suggestions(request):
    """GET /api/search/suggestions/?q=dja ← {"projects": [...], "skills": [...], "categories": [...]}"""
    query = request.GET.get("q", "").strip()
    if not query:
        return {"projects": [], "skills": [], "categories": []}
    return {
        "projects": [{"id": row["id"], "title": row["text"]}
                     for row in _suggest("dbo.Projects", "ProjectID", "Title", "AND ProjectStatus = 'Open'", query)],
        "skills": [{"id": row["id"], "name": row["text"]} for row in _suggest("dbo.Skills", "SkillID", "SkillName", "", query)],
        "categories": [{"id": row["id"], "name": row["text"]} for row in _suggest("dbo.Categories", "CategoryID", "CategoryName", "", query)],
    }
