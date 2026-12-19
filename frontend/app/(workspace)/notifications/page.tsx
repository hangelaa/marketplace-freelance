import type { Metadata } from "next";
import { NotificationsView } from "@/components/marketplace/notifications";
export const metadata: Metadata = { title: "اعلان‌ها" };
export default function NotificationsPage() { return <NotificationsView />; }
