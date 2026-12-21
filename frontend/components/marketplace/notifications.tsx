"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Bell, CheckCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { marketplace, errorMessage } from "@/lib/api/marketplace";
import { dateText } from "@/lib/marketplace";
import type { AppNotification, NotificationKind, NotificationList } from "@/types/marketplace";
import { useRealtime, useResource } from "./hooks";
import { EmptyState, ErrorState, LoadingState, PageHeading } from "./primitives";

export const NOTIFICATIONS_CHANGED = "peyvand:notifications-changed";

// مقصد هر اعلان: رویدادهای همکاری به فضای کاری، رویدادهای پیشنهاد به صفحه‌ی مرتبط
function target(item: AppNotification): string | null {
  if (!item.project) return null;
  const id = item.project.id;
  const routes: Record<NotificationKind, string> = {
    proposal_received: `/projects/${id}/`,
    proposal_rejected: "/my/proposals/",
    proposal_accepted: `/workspaces/${id}/`,
    message_received: `/messages/?project=${id}`,
    work_submitted: `/workspaces/${id}/`,
    revision_requested: `/workspaces/${id}/`,
    project_completed: `/workspaces/${id}/`,
    review_received: `/workspaces/${id}/`,
  };
  return routes[item.kind];
}

export function NotificationsView() {
  const [onlyUnread, setOnlyUnread] = useState(false);
  const resource = useResource<NotificationList>(`my/notifications/?limit=100${onlyUnread ? "&unread=1" : ""}`);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function markRead(body: { ids: number[] } | { all: true }) {
    if (pending) return;
    setPending(true); setError("");
    try {
      await marketplace("my/notifications/read/", { method: "POST", body: JSON.stringify(body) });
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
      await resource.reload();
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setPending(false); }
  }
  useRealtime(event => { if (event.type === "notification.new" || event.type === "notification.read") void resource.reload(); }, () => void resource.reload());
  const data = resource.data;
  return <div className="pm-page">
    <PageHeading eyebrow="در جریان همکاری‌ها" title="اعلان‌ها" description="پیشنهادهای تازه، پیام‌ها، تحویل کار و نظرهای دریافتی." action={<div className="pm-actions">
      <Button variant="outline" className="pm-button pm-button--secondary" disabled={resource.loading} onClick={() => void resource.reload()}><RefreshCw aria-hidden="true" />تازه‌سازی</Button>
      <Button className="pm-button" disabled={pending || !data?.unread_count} onClick={() => void markRead({ all: true })}><CheckCheck aria-hidden="true" />خواندن همه</Button>
    </div>} />
    <div className="pm-workspace-tabs" role="group" aria-label="فیلتر اعلان‌ها">
      <button type="button" className={`pm-button ${onlyUnread ? "pm-button--secondary" : ""}`} aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>همه</button>
      <button type="button" className={`pm-button ${onlyUnread ? "" : "pm-button--secondary"}`} aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>خوانده‌نشده{data && data.unread_count > 0 ? ` (${new Intl.NumberFormat("fa-IR").format(data.unread_count)})` : ""}</button>
    </div>
    {error && <p role="alert" className="pm-feedback pm-feedback--error">{error}</p>}
    {resource.loading && !data ? <LoadingState /> : resource.error ? <ErrorState error={resource.error} retry={() => void resource.reload()} /> : data && (data.results.length === 0
      ? <section className="pm-panel"><EmptyState title={onlyUnread ? "اعلان خوانده‌نشده‌ای نداری" : "هنوز اعلانی نداری"} description="رویدادهای پروژه‌ها و پیشنهادهایت اینجا نمایش داده می‌شوند." /></section>
      : <section className="pm-panel"><ul className="pm-notification-list">{data.results.map(item => {
        const href = target(item);
        return <li key={item.id} className={item.read_at ? "" : "pm-notification--unread"}>
          <Bell size={20} aria-hidden="true" />
          <div className="pm-notification-body">
            <p><strong>{item.title}</strong>{!item.read_at && <span className="pm-tag">جدید</span>}</p>
            {item.project?.title && <p className="pm-muted" dir="auto">{item.project.title}</p>}
            <p className="pm-field-hint">{dateText(item.created_at)}</p>
          </div>
          <div className="pm-actions">
            {href && <Link className="pm-link" href={href} onClick={() => { if (!item.read_at) void markRead({ ids: [item.id] }); }}>مشاهده<ArrowLeft size={16} aria-hidden="true" /></Link>}
            {!item.read_at && <Button variant="outline" className="pm-button pm-button--secondary" disabled={pending} onClick={() => void markRead({ ids: [item.id] })}>خوانده شد</Button>}
          </div>
        </li>;
      })}</ul></section>)}
  </div>;
}
