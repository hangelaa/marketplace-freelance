import Link from "next/link";
import { PageHeading } from "@/components/marketplace/primitives";
import type { Metadata } from "next";
import { HomeOverview } from "@/components/marketplace/home-overview";
import { getSession } from "@/lib/auth/server";

export const metadata: Metadata = { title: "خانه" };
export default async function HomePage() {
  const session = await getSession();
  if (session.status !== "authenticated") return null;
  if (session.user.userType === "Admin") return <PageHeading title="حساب مدیر" description="با این حساب می‌توانید پروژه‌های باز را بررسی کنید." action={<Link className="pm-link" href="/projects/">کشف پروژه‌ها</Link>} />;
  return <HomeOverview key={session.user.email} email={session.user.email} preference={session.user.dashboardPreference} />;
}
