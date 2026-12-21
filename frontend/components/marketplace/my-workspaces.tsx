"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, MessagesSquare, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { moneyText, numberText, pricingLabels, projectStatuses } from "@/lib/marketplace";
import type { Results, WorkspaceSummary } from "@/types/marketplace";
import { useMarketplaceRefresh, useResource } from "./hooks";
import { EmptyState, ErrorState, LoadingState, PageHeading, StatusBadge } from "./primitives";

export function MyWorkspaces() {
  const resource = useResource<Results<WorkspaceSummary>>("my/workspaces/");
  useMarketplaceRefresh("workspaces", resource.reload);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const rows = resource.data?.results.filter(item => (!status || item.status === status) && `${item.title} ${item.other_party}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return <div className="pm-page">
    <PageHeading eyebrow="از توافق تا تحویل" title="همکاری‌های من" description="گفتگو، تحویل کار و پیگیری نتیجه؛ فضای مشترک تو و همکارت." action={<Button variant="outline" className="pm-button pm-button--secondary" disabled={resource.loading} onClick={() => void resource.reload()}><RefreshCw aria-hidden="true" />تازه‌سازی</Button>} />
    <section className="pm-panel"><div className="pm-panel-body pm-filters"><div className="pm-field"><label htmlFor="workspace-search">پروژه یا همکار</label><input id="workspace-search" className="pm-input" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="جستجو در همکاری‌ها…" /></div><div className="pm-field"><label htmlFor="workspace-status">وضعیت همکاری</label><select id="workspace-status" className="pm-input" value={status} onChange={event => setStatus(event.target.value)}><option value="">همه وضعیت‌ها</option>{Object.entries(projectStatuses).filter(([key]) => key !== "Draft" && key !== "Open").map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div></div></section>
    {resource.loading ? <LoadingState /> : resource.error ? <ErrorState error={resource.error} retry={() => void resource.reload()} /> : rows && (rows.length ? <div className="pm-project-grid">{rows.map(item => <article className="pm-panel pm-project-card" key={item.project_id}>
      <div className="pm-card-top"><StatusBadge status={item.status} /><span className="pm-tag">{item.my_role === "client" ? "کارفرما" : "فریلنسر"}</span></div>
      <h2><Link href={`/workspaces/${item.project_id}/`}>{item.title}</Link></h2><p className="pm-muted">همکار: <bdi>{item.other_party}</bdi></p>
      <dl className="pm-card-meta"><div><dt>{pricingLabels[item.pricing_type]} توافق‌شده</dt><dd>{moneyText(item.agreed_amount)}</dd></div><div><dt>پیام خوانده‌نشده</dt><dd>{numberText(item.unread_messages)}</dd></div></dl>
      <Link className="pm-link" href={`/workspaces/${item.project_id}/`}><MessagesSquare size={20} aria-hidden="true" />ورود به فضای همکاری<ArrowLeft size={16} aria-hidden="true" /></Link>
    </article>)}</div> : <section className="pm-panel"><EmptyState title={search || status ? "همکاری‌ای با این فیلتر پیدا نشد" : "هنوز همکاری‌ای شروع نشده"} description={search || status ? "عبارت جستجو یا وضعیت را تغییر بده." : "پس از پذیرش پیشنهاد، فضای مشترک پروژه در این بخش نمایش داده می‌شود."} action={<Link className="pm-link" href="/projects/">کشف پروژه‌ها<ArrowLeft size={16} aria-hidden="true" /></Link>} /></section>)}
  </div>;
}
