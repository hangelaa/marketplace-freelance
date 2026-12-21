"use client";
import Link from "next/link";
import { numberText } from "@/lib/marketplace";
import type { ProjectWorkspace, Results, WorkspaceSummary } from "@/types/marketplace";
import { useMarketplaceRefresh, useResource } from "./hooks";
import { EmptyState, ErrorState, LoadingState, PageHeading } from "./primitives";
import { ProjectConversation } from "./project-conversation";

export function Messages({ projectId }: { projectId?: number }) {
  return <div className="pm-page">
    <PageHeading title="پیام‌ها" action={projectId && <Link className="pm-link" href="/messages/">همه گفتگوها</Link>} />
    {projectId ? <Thread projectId={projectId} /> : <Inbox />}
  </div>;
}

function Inbox() {
  const inbox = useResource<Results<WorkspaceSummary>>("my/workspaces/");
  useMarketplaceRefresh("workspaces", inbox.reload);
  if (inbox.error) return <ErrorState error={inbox.error} retry={inbox.reload} />;
  if (!inbox.data) return <LoadingState />;
  const rows = inbox.data.results;
  return <section className="pm-panel" aria-label="گفتگوهای پروژه‌ها">
    {rows.length ? <ul className="pm-home-list">{rows.map(item => <li key={item.project_id}>
      <Link className="pm-link w-full" href={`/messages/?project=${item.project_id}`}>
        <span className="pm-avatar" aria-hidden="true">{Array.from(item.other_party.trim())[0]}</span>
        <span className="min-w-0 flex-1 truncate"><bdi>{item.other_party}</bdi><span className="pm-muted block truncate">{item.title}</span></span>
        {item.unread_messages > 0 && <span className="pm-unread-badge" aria-label={`${numberText(item.unread_messages)} پیام خوانده‌نشده`}>{numberText(item.unread_messages)}</span>}
      </Link>
    </li>)}</ul> : <EmptyState title="هنوز گفتگویی نداری" description="پس از پذیرش پیشنهاد، گفتگوی پروژه اینجا نمایش داده می‌شود." action={<Link className="pm-link" href="/projects/">کشف پروژه‌ها</Link>} />}
  </section>;
}

function Thread({ projectId }: { projectId: number }) {
  const workspace = useResource<ProjectWorkspace>(`projects/${projectId}/workspace/`);
  useMarketplaceRefresh("workspace", workspace.reload, projectId);
  if (workspace.error) return <ErrorState error={workspace.error} retry={workspace.reload} />;
  if (!workspace.data) return <LoadingState />;
  const { my_role, freelancer, client, actions, project } = workspace.data;
  return <>
    <Link className="pm-link" href={`/workspaces/${projectId}/`}>فضای همکاری: <bdi>{project.title}</bdi></Link>
    <ProjectConversation projectId={projectId} party={my_role === "client" ? freelancer : client} canSend={actions.includes("send_message")} active />
  </>;
}
