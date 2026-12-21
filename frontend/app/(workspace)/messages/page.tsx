import { notFound } from "next/navigation";
import { Messages } from "@/components/marketplace/messages";

export const metadata = { title: "پیام‌ها" };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ project?: string | string[] }> }) {
  const { project } = await searchParams;
  if (project === undefined) return <Messages />;
  if (typeof project !== "string" || !/^[1-9]\d*$/.test(project) || !Number.isSafeInteger(Number(project))) notFound();
  return <Messages projectId={Number(project)} />;
}
