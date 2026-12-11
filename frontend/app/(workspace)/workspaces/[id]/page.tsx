import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectWorkspaceView } from "@/components/marketplace/project-workspace";
export const metadata: Metadata = { title: "فضای همکاری پروژه" };
export default async function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  return <ProjectWorkspaceView key={id} projectId={Number(id)} />;
}
