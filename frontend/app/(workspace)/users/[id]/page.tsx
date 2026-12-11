import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProfileView } from "@/components/marketplace/profile";
export const metadata: Metadata = { title: "پروفایل کاربر" };
export default async function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  return <ProfileView key={id} userId={Number(id)} />;
}
