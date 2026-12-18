"use client";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { CheckCheck, ExternalLink, MessagesSquare, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { marketplace, MarketplaceError, errorMessage } from "@/lib/api/marketplace";
import { dateText, moneyText, numberText, pricingLabels } from "@/lib/marketplace";
import type { ProjectReviews, ProjectWorkspace, Submission } from "@/types/marketplace";
import { useRealtime, useResource, useUnsavedChanges } from "./hooks";
import { ConfirmDialog, EmptyState, ErrorState, FieldError, LoadingState, PageHeading, StatusBadge } from "./primitives";
import { ProjectConversation } from "./project-conversation";
import { ReviewList } from "./reputation";

const submissionLabels: Record<Submission["status"], string> = { "Pending Review": "در انتظار بررسی", Approved: "تأییدشده", "Revision Requested": "اصلاح درخواست شده" };
function resultLink(value: string) {
  try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:" ? url.href : null; } catch { return null; }
}

export function ProjectWorkspaceView({ projectId }: { projectId: number }) {
  const resource = useResource<ProjectWorkspace>(`projects/${projectId}/workspace/`);
  const workspace = resource.data;
  const reviews = useResource<ProjectReviews>(workspace?.status === "Completed" ? `projects/${projectId}/reviews/` : null);
  const [tab, setTab] = useState<"deliveries" | "messages">("deliveries");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [rating, setRating] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, setPending] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [approving, setApproving] = useState(false);
  const busy = useRef(false);
  useUnsavedChanges(!!(description || url || note || feedback || rating));
  // تحویل، درخواست اصلاح، تکمیل یا نظر طرف مقابل: وضعیت فضای کاری بدون رفرش صفحه تازه می‌شود
  useRealtime(event => {
    if (event.type === "notification.new" && event.notification.project?.id === projectId && event.notification.kind !== "message_received" && !busy.current) void refresh();
  });
  async function refresh() {
    const fresh = await resource.reload();
    const freshReviews = fresh?.status === "Completed" && reviews.data ? await reviews.reload() : true;
    if (fresh && freshReviews) { setBlocked(false); return true; }
    return false;
  }
  async function perform(action: "submit_work" | "approve" | "request_revision" | "review", payload: object) {
    if (busy.current || blocked || !workspace?.actions.includes(action) || resource.loading || resource.error) return;
    busy.current = true; setPending(true); setError(""); setFields({}); setNotice("");
    const path = { submit_work: "submissions", approve: "approve", request_revision: "request-revision", review: "reviews" }[action];
    try {
      await marketplace(`projects/${projectId}/${path}/`, { method: "POST", body: JSON.stringify(payload) });
      setBlocked(true); setApproving(false);
      if (action === "submit_work") { setDescription(""); setUrl(""); }
      if (action === "request_revision") setNote("");
      if (action === "review") { setFeedback(""); setRating(""); }
      setNotice("عملیات ثبت شد.");
      if (!await refresh()) setError("عملیات ثبت شد، اما وضعیت تازه دریافت نشد. پیش از ادامه، اطلاعات را تازه‌سازی کن.");
    } catch (reason) {
      if (reason instanceof MarketplaceError) setFields(reason.fields);
      setError(errorMessage(reason)); setApproving(false);
      setBlocked(true);
      await refresh();
    } finally { busy.current = false; setPending(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>, action: "submit_work" | "request_revision" | "review", payload: object) {
    event.preventDefault(); void perform(action, payload);
  }
  if (resource.error) return <ErrorState error={resource.error} retry={() => void refresh()} />;
  if (!workspace) return <LoadingState label="در حال دریافت فضای همکاری…" />;
  const disabled = pending || blocked || resource.loading;
  const party = workspace.my_role === "client" ? workspace.freelancer : workspace.client;
  return <div className="pm-page">
    <PageHeading eyebrow="فضای مشترک پروژه" title={workspace.project.title} description={`شما ${workspace.my_role === "client" ? "کارفرما" : "فریلنسر"} این همکاری هستید.`} action={<StatusBadge status={workspace.status} />} />
    <div className="pm-actions"><Link className="pm-link" href="/workspaces/">بازگشت به همکاری‌ها</Link><Link className="pm-link" href={`/projects/${projectId}/`}>شرح پروژه</Link><Button className="pm-button pm-button--secondary" variant="outline" disabled={pending || resource.loading} onClick={() => void refresh()}><RefreshCw aria-hidden="true" />تازه‌سازی وضعیت</Button></div>
    {notice && <p className="pm-feedback pm-feedback--success" role="status">{notice}</p>}
    {error && <p className="pm-feedback pm-feedback--error" role="alert">{error}{blocked && " پیش از ادامه، وضعیت را تازه‌سازی کن."}</p>}
    <section className="pm-panel"><div className="pm-panel-header"><h2>توافق همکاری</h2><Link className="pm-link" href={`/users/${party.id}/`}>پروفایل {party.name}</Link></div><div className="pm-panel-body"><dl className="pm-card-meta"><div><dt>{pricingLabels[workspace.agreement.pricing_type]}</dt><dd>{moneyText(workspace.agreement.amount)}</dd></div><div><dt>زمان تخمینی</dt><dd>{numberText(workspace.agreement.estimated_days)} روز</dd></div>{workspace.agreement.estimated_hours && <div><dt>ساعات تخمینی</dt><dd>{moneyText(workspace.agreement.estimated_hours)} ساعت</dd></div>}<div><dt>مهلت پروژه</dt><dd>{dateText(workspace.project.deadline)}</dd></div></dl></div></section>
    <nav className="pm-workspace-tabs" aria-label="بخش‌های همکاری"><button type="button" className={`pm-button ${tab === "deliveries" ? "" : "pm-button--secondary"}`} aria-pressed={tab === "deliveries"} onClick={() => setTab("deliveries")}><CheckCheck aria-hidden="true" />تحویل و نتیجه</button><button type="button" className={`pm-button ${tab === "messages" ? "" : "pm-button--secondary"}`} aria-pressed={tab === "messages"} onClick={() => setTab("messages")}><MessagesSquare aria-hidden="true" />گفتگوی پروژه</button></nav>
    <div hidden={tab !== "messages"}><ProjectConversation projectId={projectId} canSend={workspace.actions.includes("send_message")} active={tab === "messages"} /></div>
    <div hidden={tab !== "deliveries"}><div className="pm-stack">
      <section className="pm-panel"><div className="pm-panel-header"><div><h2>تاریخچه تحویل‌ها</h2><p className="pm-muted">همه نسخه‌ها و درخواست‌های اصلاح، به ترتیب تحویل</p></div></div>
        {!workspace.submissions.length ? <EmptyState title="هنوز کاری تحویل نشده" description="پس از تحویل نتیجه توسط فریلنسر، نسخه‌ها در این بخش نمایش داده می‌شوند." /> : <ol className="pm-deliveries">{workspace.submissions.map(item => <li key={item.id} className="pm-panel-body"><div className="pm-card-top"><h3 className="pm-section-title">نسخه {numberText(item.version)}</h3><span className="pm-tag">{submissionLabels[item.status]}</span></div><p className="pm-muted">تحویل در {dateText(item.submitted_at)}{item.reviewed_at && ` · بررسی در ${dateText(item.reviewed_at)}`}</p><p className="pm-text" dir="auto">{item.description}</p>{resultLink(item.result_url) && <a className="pm-link" href={resultLink(item.result_url)!} target="_blank" rel="noopener noreferrer">مشاهده نتیجه کار<ExternalLink size={16} aria-hidden="true" /></a>}{item.review_note && <div className="pm-readonly"><strong>توضیحات اصلاح</strong><p className="pm-text" dir="auto">{item.review_note}</p></div>}</li>)}</ol>}
      </section>
      {workspace.actions.includes("submit_work") && <section className="pm-panel"><div className="pm-panel-header"><div><h2>{workspace.status === "Requested Revision" ? "تحویل نسخه اصلاح‌شده" : "تحویل نتیجه کار"}</h2><p className="pm-muted">نتیجه با لینک ارسال می‌شود؛ بارگذاری فایل در این نسخه پشتیبانی نمی‌شود.</p></div></div><form className="pm-panel-body pm-stack" onSubmit={event => submit(event, "submit_work", { description: description.trim(), result_url: url.trim() })}><fieldset className="pm-action-fields pm-stack" disabled={disabled}><div className="pm-field"><label htmlFor="delivery-description">توضیحات کار انجام‌شده *</label><textarea className="pm-input" id="delivery-description" dir="auto" required maxLength={4000} value={description} onChange={event => setDescription(event.target.value)} aria-invalid={!!fields.description} aria-describedby="delivery-description-error" /><FieldError id="delivery-description-error">{fields.description}</FieldError></div><div className="pm-field"><label htmlFor="delivery-url">لینک نتیجه کار *</label><input id="delivery-url" className="pm-input" type="url" dir="ltr" required maxLength={2048} value={url} onChange={event => setUrl(event.target.value)} aria-invalid={!!fields.result_url} aria-describedby="delivery-url-error" /><FieldError id="delivery-url-error">{fields.result_url}</FieldError></div><div className="pm-actions"><Button className="pm-button" type="submit" disabled={disabled || !description.trim() || !resultLink(url.trim())}>{pending ? "در حال ثبت…" : "ثبت تحویل"}</Button></div></fieldset></form></section>}
      {(workspace.actions.includes("approve") || workspace.actions.includes("request_revision")) && <section className="pm-panel"><div className="pm-panel-header"><h2>بررسی نتیجه کار</h2></div><div className="pm-panel-body pm-stack"><p className="pm-muted">نتیجه آخرین نسخه را بررسی کن. تأیید نهایی، همکاری را تکمیل می‌کند؛ برای ادامه کار، اصلاحات را توضیح بده.</p>{workspace.actions.includes("approve") && <div className="pm-actions"><Button className="pm-button" disabled={disabled} onClick={() => setApproving(true)}>تأیید نهایی و تکمیل پروژه</Button></div>}{workspace.actions.includes("request_revision") && <form className="pm-stack" onSubmit={event => submit(event, "request_revision", { note: note.trim() })}><div className="pm-field"><label htmlFor="revision-note">توضیحات اصلاح *</label><textarea id="revision-note" className="pm-input" dir="auto" required maxLength={2000} disabled={disabled} value={note} onChange={event => setNote(event.target.value)} aria-invalid={!!fields.note} aria-describedby="revision-note-error" /><FieldError id="revision-note-error">{fields.note}</FieldError></div><div className="pm-actions"><Button className="pm-button pm-button--secondary" variant="outline" disabled={disabled || !note.trim()} type="submit">درخواست اصلاح</Button></div></form>}</div></section>}
      {workspace.status === "Completed" && <section className="pm-panel"><div className="pm-panel-header"><h2>نظر و امتیاز همکاری</h2></div><div className="pm-panel-body pm-stack">
        {reviews.loading ? <LoadingState /> : reviews.error ? <ErrorState error={reviews.error} retry={() => void reviews.reload()} /> : reviews.data && <><ReviewList reviews={reviews.data.results} />{reviews.data.my_review && <p className="pm-feedback pm-feedback--success">نظر شما ثبت شده است. هر نفر فقط یک نظر برای این همکاری ثبت می‌کند.</p>}{reviews.data.can_review && workspace.actions.includes("review") && <form className="pm-stack" onSubmit={event => submit(event, "review", { rating: Number(rating), feedback: feedback.trim() })}><fieldset className="pm-action-fields pm-stack" disabled={disabled}><div className="pm-field"><label htmlFor="review-rating">امتیاز به {party.name} *</label><select className="pm-input" id="review-rating" required value={rating} onChange={event => setRating(event.target.value)} aria-invalid={!!fields.rating} aria-describedby="review-rating-error"><option value="">یک امتیاز انتخاب کن</option>{[1, 2, 3, 4, 5].map(value => <option value={value} key={value}>{numberText(value)} از ۵</option>)}</select><FieldError id="review-rating-error">{fields.rating}</FieldError></div><div className="pm-field"><label htmlFor="review-feedback">تجربه همکاری (اختیاری)</label><textarea id="review-feedback" className="pm-input" dir="auto" maxLength={2000} value={feedback} onChange={event => setFeedback(event.target.value)} aria-invalid={!!fields.feedback} aria-describedby="review-feedback-error" /><FieldError id="review-feedback-error">{fields.feedback}</FieldError></div><p className="pm-field-hint">نظر در پروفایل همکارت نمایش داده می‌شود و در این نسخه قابل ویرایش نیست.</p><div className="pm-actions"><Button className="pm-button" type="submit" disabled={disabled || !rating}>ثبت نظر و امتیاز</Button></div></fieldset></form>}</>}
      </div></section>}
    </div></div>
    <ConfirmDialog open={approving} title="پروژه تکمیل شود؟" description="با تأیید نهایی، نتیجه کار پذیرفته و پروژه تکمیل می‌شود. پس از آن امکان درخواست اصلاح یا تحویل نسخه تازه وجود ندارد." confirmLabel="تأیید و تکمیل پروژه" pending={pending} onClose={() => { if (!pending) setApproving(false); }} onConfirm={() => void perform("approve", {})} />
  </div>;
}
