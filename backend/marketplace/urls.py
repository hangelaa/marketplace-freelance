from django.urls import path

from . import catalog, messaging, notifications, portfolio, profile, projects, proposals, reviews, search, workspace

urlpatterns = [
    # داده‌های مرجع
    path("categories/", catalog.categories),
    path("skills/", catalog.skills),
    # پروژه‌ها
    path("projects/", projects.projects_collection),                                # GET فهرست، POST ساخت
    path("projects/<int:project_id>/", projects.project_detail),                    # GET جزئیات، PUT ویرایش
    path("projects/<int:project_id>/publish/", projects.publish_project),           # POST انتشار پیش‌نویس
    path("projects/<int:project_id>/proposals/", proposals.project_proposals),      # GET بررسی، POST ارسال پیشنهاد
    path("my/projects/", projects.my_projects),
    # پیشنهادها
    path("my/proposals/", proposals.my_proposals),
    path("proposals/<int:proposal_id>/withdraw/", proposals.withdraw_proposal),
    path("proposals/<int:proposal_id>/accept/", proposals.accept_proposal),
    path("proposals/<int:proposal_id>/reject/", proposals.reject_proposal),
    # پروفایل
    path("profile/", profile.profile),
    path("users/<int:user_id>/", profile.public_profile),
    path("profile/portfolio/", portfolio.add_portfolio),
    path("profile/portfolio/<int:item_id>/delete/", portfolio.delete_portfolio),
    path("profile/certificates/", portfolio.add_certificate),
    path("profile/certificates/<int:item_id>/delete/", portfolio.delete_certificate),
    # جستجو
    path("search/suggestions/", search.suggestions),
    # فضای کاری و چرخه‌ی حیات
    path("my/workspaces/", workspace.my_workspaces),
    path("projects/<int:project_id>/workspace/", workspace.workspace),
    path("projects/<int:project_id>/submissions/", workspace.submit_work),
    path("projects/<int:project_id>/approve/", workspace.approve_work),
    path("projects/<int:project_id>/request-revision/", workspace.request_revision),
    path("projects/<int:project_id>/cancel/", workspace.cancel_project),
    # پیام‌ها
    path("projects/<int:project_id>/messages/", messaging.project_messages),
    path("my/unread/", messaging.my_unread),
    # اعلان‌ها
    path("my/notifications/", notifications.my_notifications),
    path("my/notifications/read/", notifications.mark_read),
    # امتیاز و نظر
    path("projects/<int:project_id>/reviews/", reviews.project_reviews),
]
