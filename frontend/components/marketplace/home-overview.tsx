"use client";
import { saveDashboard } from "@/lib/api/auth";
import Link from "next/link";
import { useState } from "react";
import { initialDashboard, rememberDashboard, roleContent, type OnboardingRole } from "@/lib/auth/onboarding";
import { ArrowLeft, BriefcaseBusiness, FileCheck2 } from "lucide-react";
import type { MyProposal, OwnedProject, Results } from "@/types/marketplace";
import { dateText, moneyText, numberText, projectStatuses } from "@/lib/marketplace";
import { useResource } from "./hooks";
import { EmptyState, ErrorState, LoadingState, PageHeading, StatusBadge } from "./primitives";

export function HomeOverview({ email, preference }: { email: string; preference?: OnboardingRole | null }) {
  const [role, setRole] = useState(() => initialDashboard(email, preference));
  const projects = useResource<Results<OwnedProject>>(role === "freelancer" ? null : "my/projects/");
  const proposals = useResource<Results<MyProposal>>(role === "employer" ? null : "my/proposals/");
  function choose(next: OnboardingRole) {
    rememberDashboard(email, next);
    setRole(next);
    // Keep the local choice usable when the server is unreachable.
    void saveDashboard(next).catch(() => undefined);
  }
  if ((!projects.data && projects.loading) || (!proposals.data && proposals.loading)) return <LoadingState label="در حال آماده‌سازی خانه…" />;
  if (projects.error) return <ErrorState error={projects.error} retry={() => void projects.reload()} />;
  if (proposals.error) return <ErrorState error={proposals.error} retry={() => void proposals.reload()} />;
  const owned = projects.data?.results ?? [];
  const sent = proposals.data?.results ?? [];
  const active = role ?? (owned.length && !sent.length ? "employer" : sent.length && !owned.length ? "freelancer" : null);
  if (!active) return <div className="pm-page">
    <PageHeading eyebrow="فضای همکاری پیوند" title="چطور می‌خواهی کار کنی؟" description="هر وقت خواستی می‌توانی داشبوردت را تغییر بدهی." />
    <div className="pm-home-grid">
      {(["freelancer", "employer"] as const).map(value => <button key={value} type="button" className="pm-panel pm-role-choice" onClick={() => choose(value)}>
        {value === "employer" ? <BriefcaseBusiness aria-hidden="true" /> : <FileCheck2 aria-hidden="true" />}
        <strong>{roleContent[value].title}</strong>
        <span className="pm-muted">{roleContent[value].description}</span>
        <span className="pm-link">ورود به داشبورد <ArrowLeft size={16} aria-hidden="true" /></span>
      </button>)}
    </div>
  </div>;
  const employer = active === "employer";
  const other = employer ? "freelancer" : "employer";
  const projectRows = owned.slice(0, 5);
  const proposalRows = sent.slice(0, 5);
  const metrics: [string, number][] = employer ? [
    ["پروژه‌های باز", owned.filter(p => p.status === "Open").length],
    ["پیشنهادهای در انتظار", owned.reduce((sum, p) => sum + p.pending_proposal_count, 0)],
    ["تحویل‌های آماده بررسی", owned.filter(p => p.status === "Submitted").length],
  ] : [
    ["پیشنهادهای من", sent.length],
    ["در انتظار پاسخ", sent.filter(p => p.status === "Pending").length],
    ["پذیرفته‌شده", sent.filter(p => p.status === "Accepted").length],
  ];
  return <div className="pm-page">
    <PageHeading eyebrow="فضای همکاری پیوند" title={`داشبورد ${roleContent[active].title}`}
      action={<Link className="pm-button" href={employer ? "/my/projects/new/" : "/projects/"}>{employer ? "ایجاد پروژه" : "کشف پروژه‌ها"}<ArrowLeft aria-hidden="true" /></Link>} />
    <dl className="pm-panel pm-home-metrics">
      {metrics.map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{numberText(count)}</dd></div>)}
    </dl>
    {employer && projects.data && (
      <section className="pm-panel" aria-labelledby="home-projects-title">
        <div className="pm-panel-header"><div><h2 id="home-projects-title"><BriefcaseBusiness size={20} aria-hidden="true" />پروژه‌ها</h2><p className="pm-muted">{numberText(projects.data.results.length)} پروژه</p></div><Link className="pm-link" href="/my/projects/">همه پروژه‌ها<ArrowLeft size={16} aria-hidden="true" /></Link></div>
        {projectRows.length ? <ul className="pm-home-list">{projectRows.map(project => <li key={project.id}><div><Link className="pm-table-title" href={`/projects/${project.id}/`}>{project.title}</Link><p className="pm-muted">{projectStatuses[project.status]} · مهلت: {dateText(project.deadline)}</p></div><span>{numberText(project.pending_proposal_count)} پیشنهاد در انتظار</span></li>)}</ul> : <EmptyState title="هنوز پروژه‌ای نداری" description="پروژه‌ای بساز یا فرصت‌های موجود را بررسی کن." action={<Link className="pm-link" href="/my/projects/new/">ایجاد پروژه<ArrowLeft size={16} aria-hidden="true" /></Link>} />}
      </section>
    )}
    {!employer && proposals.data && (
      <section className="pm-panel" aria-labelledby="home-proposals-title">
        <div className="pm-panel-header"><div><h2 id="home-proposals-title"><FileCheck2 size={20} aria-hidden="true" />پیشنهادها</h2><p className="pm-muted">{numberText(proposals.data.results.length)} پیشنهاد ارسال‌شده</p></div><Link className="pm-link" href="/my/proposals/">همه پیشنهادها<ArrowLeft size={16} aria-hidden="true" /></Link></div>
        {proposalRows.length ? <ul className="pm-home-list">{proposalRows.map(proposal => <li key={proposal.id}><div><Link className="pm-table-title" href={`/projects/${proposal.project.id}/`}>{proposal.project.title}</Link><p className="pm-muted">{dateText(proposal.created_at)} · وضعیت پروژه: {projectStatuses[proposal.project.status]}</p></div><div className="pm-home-proposal-status"><StatusBadge status={proposal.status} /><bdi>{moneyText(proposal.amount)}</bdi></div></li>)}</ul> : <EmptyState title="هنوز پیشنهادی نفرستاده‌ای" description="پروژه‌های باز را پیدا کن و برای فرصت مناسب پیشنهاد بفرست." action={<Link className="pm-link" href="/projects/">کشف پروژه‌ها<ArrowLeft size={16} aria-hidden="true" /></Link>} />}
      </section>
    )}
    <button className="pm-link" type="button" onClick={() => choose(other)}>تغییر به داشبورد {roleContent[other].title}<ArrowLeft size={16} aria-hidden="true" /></button>
  </div>;
}
