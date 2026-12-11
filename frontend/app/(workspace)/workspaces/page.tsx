import type { Metadata } from "next";
import { MyWorkspaces } from "@/components/marketplace/my-workspaces";
export const metadata: Metadata = { title: "همکاری‌های من" };
export default function WorkspacesPage() { return <MyWorkspaces />; }
