"use client";
import Link from "next/link";
import { redirect, usePathname } from "next/navigation";
import { BriefcaseBusiness, Bell, Compass, FileCheck2, ArrowUpLeft, House, Layers, MessagesSquare, PanelRightClose, UserRound } from "lucide-react";
import { createContext, useEffect, useState } from "react";
import { marketplace } from "@/lib/api/marketplace";
import type { NotificationList, UnreadMessages } from "@/types/marketplace";
import { NOTIFICATIONS_CHANGED } from "./notifications";
import { useRealtime } from "./hooks";
import { numberText } from "@/lib/marketplace";
import { Brand } from "@/components/branding/brand";
import { LogoutButton } from "@/components/auth/logout-button";
import { SessionGuard } from "@/components/auth/session-guard";
import type { ReactNode } from "react";

const links = [
  { href: "/home/", label: "خانه", detail: "نمای کلی همکاری‌ها", icon: House },
  { href: "/my/projects/", label: "پروژه‌های من", detail: "مدیریت و دریافت پیشنهاد", icon: BriefcaseBusiness },
  { href: "/projects/", label: "کشف پروژه‌ها", detail: "فرصت‌های تازه برای همکاری", icon: Compass },
  { href: "/my/proposals/", label: "پیشنهادهای من", detail: "پیگیری مسیر همکاری", icon: FileCheck2 },
  { href: "/workspaces/", label: "همکاری‌های من", detail: "تحویل و نتیجه", icon: Layers },
  { href: "/messages/", label: "پیام‌ها", detail: "گفتگوهای پروژه‌ها", icon: MessagesSquare },
  { href: "/notifications/", label: "اعلان‌ها", detail: "رویدادهای تازه همکاری", icon: Bell },
  { href: "/profile/", label: "پروفایل من", detail: "مهارت‌ها و سابقه همکاری", icon: UserRound },
];
export const AdminContext = createContext(false);

function MemberNavigation() {
  const [unread, setUnread] = useState<number | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState<number | null>(null);
  // شمارنده‌ها با رویدادهای WebSocket تازه می‌شوند (و پس از هر اتصال مجدد)
  const live = useRealtime(event => {
    if (event.type === "notification.read") setUnreadNotifications(event.unread_count);
    if (event.type === "notification.new") setUnreadNotifications(count => (count ?? 0) + 1);
    if (event.type === "message.new" || event.type === "message.read" || event.type === "unread.changed" || event.type === "notification.new") window.dispatchEvent(new Event("peyvand:unread-changed"));
  }, () => window.dispatchEvent(new Event("peyvand:unread-changed")));
  useEffect(() => {
    const controller = new AbortController();
    let reading = false;
    async function refreshUnread() {
      if (document.visibilityState !== "visible" || reading) return;
      reading = true;
      try {
        const [messages, notifications] = await Promise.all([
          marketplace<UnreadMessages>("my/unread/", { signal: controller.signal }),
          marketplace<NotificationList>("my/notifications/?unread=1&limit=1", { signal: controller.signal }),
        ]);
        if (!controller.signal.aborted) { setUnread(messages.total); setUnreadNotifications(notifications.unread_count); }
      } catch { if (!controller.signal.aborted) { setUnread(null); setUnreadNotifications(null); } }
      finally { reading = false; }
    }
    void refreshUnread();
    // پشتیبان: فقط وقتی اتصال زنده برقرار نیست، هر ۶۰ ثانیه
    const timer = live === "open" ? undefined : window.setInterval(() => void refreshUnread(), 60000);
    window.addEventListener("peyvand:unread-changed", refreshUnread);
    window.addEventListener(NOTIFICATIONS_CHANGED, refreshUnread);
    document.addEventListener("visibilitychange", refreshUnread);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("peyvand:unread-changed", refreshUnread); window.removeEventListener(NOTIFICATIONS_CHANGED, refreshUnread); document.removeEventListener("visibilitychange", refreshUnread); };
  }, [live]);
  return <Navigation unread={unread} unreadNotifications={unreadNotifications} />;
}

function Navigation({ admin, unread, unreadNotifications }: { admin?: boolean; unread?: number | null; unreadNotifications?: number | null }) {
  const pathname = usePathname();
  return <nav aria-label="فضای کار پیوند">{links.filter(link => !admin || link.href === "/home/" || link.href === "/projects/").map(({ href, label, detail, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return <Link key={href} href={href} title={label} className={`pm-nav-link${active ? " pm-nav-link--active" : ""}`} aria-current={active ? "page" : undefined}><Icon size={32} aria-hidden="true" /><span className="pm-nav-label">{label}<small>{detail}</small></span>{href === "/messages/" && unread != null && unread > 0 && <span className="pm-unread-badge" aria-label={`${numberText(unread)} پیام خوانده‌نشده`}>{numberText(unread)}</span>}{href === "/notifications/" && unreadNotifications != null && unreadNotifications > 0 && <span className="pm-unread-badge" aria-label={`${numberText(unreadNotifications)} اعلان خوانده‌نشده`}>{numberText(unreadNotifications)}</span>}</Link>;
      })}</nav>;
}

export function WorkspaceShell({ name, admin, children }: { name: string; admin: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const toggleLabel = collapsed ? "باز کردن منو" : "جمع کردن منو";
  if (admin && !/^\/(home|projects(?:\/\d+)?|users\/\d+)\/?$/.test(pathname)) redirect("/home/");
  return <div className="marketplace" data-collapsed={collapsed}>
    <SessionGuard />
    <header className="pm-topbar"><Brand /><div className="pm-account"><span className="pm-account-name"><span className="pm-avatar" aria-hidden="true">{Array.from(name.trim())[0] || "پ"}</span><bdi>{name}</bdi></span><LogoutButton /></div></header>
    <div className="pm-layout">
      <aside className="pm-sidebar">
        <div className="pm-sidebar-head">
          <p className="pm-sidebar-label">فضای همکاری</p>
          <button type="button" aria-label={toggleLabel} title={toggleLabel} aria-expanded={!collapsed} aria-controls="workspace-links" onClick={() => setCollapsed(value => !value)}>
            <PanelRightClose size={20} aria-hidden="true" />
          </button>
        </div>
        <div id="workspace-links">{admin ? <Navigation admin /> : <MemberNavigation />}</div>
        {!admin && <div className="pm-sidebar-note"><span className="pm-eyebrow">از ایده تا همکاری</span><p>یک حساب، دو مسیر.<br />پروژه بسپار یا پیشنهاد بده.</p><Link href="/">صفحه اصلی<ArrowUpLeft size={16} aria-hidden="true" /></Link></div>}
      </aside>
      <main id="main-content" tabIndex={-1} className="pm-main"><AdminContext.Provider value={admin}>{children}</AdminContext.Provider></main>
    </div>
    <footer className="pm-footer">پیوند؛ کار خوب، با یک پیوند شروع می‌شود.</footer>
  </div>;
}
