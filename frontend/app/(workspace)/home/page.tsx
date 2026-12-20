import type { Metadata } from "next";
import { HomeOverview } from "@/components/marketplace/home-overview";
import { getSession } from "@/lib/auth/server";

export const metadata: Metadata = { title: "خانه" };
export default async function HomePage() {
  const session = await getSession();
  if (session.status !== "authenticated") return null;
  return <HomeOverview key={session.user.email} email={session.user.email} />;
}
