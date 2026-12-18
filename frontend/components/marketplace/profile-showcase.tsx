"use client";
import { useState, type FormEvent } from "react";
import { Award, ExternalLink, FolderKanban, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { marketplace, MarketplaceError, errorMessage } from "@/lib/api/marketplace";
import { dateText, todayISO } from "@/lib/marketplace";
import type { Certificate, PortfolioItem } from "@/types/marketplace";
import { ConfirmDialog, FieldError } from "./primitives";

function safeLink(value: string | null) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:" ? url.href : null; } catch { return null; }
}

type Kind = "portfolio" | "certificates";
const empty = { title: "", description: "", issuer: "", issue_date: "", url: "" };

/** نمونه‌کارها و گواهی‌نامه‌ها؛ با editable=true (پروفایل خود کاربر) افزودن و حذف هم فعال است. */
export function ProfileShowcase({ portfolio, certificates, editable, onChanged }: {
  portfolio: PortfolioItem[]; certificates: Certificate[]; editable: boolean; onChanged?: () => void;
}) {
  return <>
    <ShowcaseSection kind="portfolio" editable={editable} onChanged={onChanged} items={portfolio.map(item => ({
      id: item.id, title: item.title, url: item.url,
      lines: [item.description].filter(Boolean) as string[],
    }))} />
    <ShowcaseSection kind="certificates" editable={editable} onChanged={onChanged} items={certificates.map(item => ({
      id: item.id, title: item.title, url: item.url,
      lines: [item.issuer && `صادرکننده: ${item.issuer}`, item.issue_date && `تاریخ صدور: ${dateText(item.issue_date)}`].filter(Boolean) as string[],
    }))} />
  </>;
}

function ShowcaseSection({ kind, items, editable, onChanged }: {
  kind: Kind; items: { id: number; title: string; url: string | null; lines: string[] }[]; editable: boolean; onChanged?: () => void;
}) {
  const isPortfolio = kind === "portfolio";
  const [adding, setAdding] = useState(false);
  const [values, setValues] = useState(empty);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError(""); setFields({});
    const body = isPortfolio
      ? { title: values.title.trim(), description: values.description.trim(), url: values.url.trim() }
      : { title: values.title.trim(), issuer: values.issuer.trim(), issue_date: values.issue_date || null, url: values.url.trim() };
    try {
      await marketplace(`profile/${kind}/`, { method: "POST", body: JSON.stringify(body) });
      setValues(empty); setAdding(false); onChanged?.();
    } catch (reason) {
      if (reason instanceof MarketplaceError) setFields(reason.fields);
      setError(errorMessage(reason));
    } finally { setPending(false); }
  }
  async function remove() {
    if (removing === null || pending) return;
    setPending(true); setError("");
    try { await marketplace(`profile/${kind}/${removing}/delete/`, { method: "POST", body: "{}" }); setRemoving(null); onChanged?.(); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setPending(false); }
  }
  const Icon = isPortfolio ? FolderKanban : Award;
  const prefix = `showcase-${kind}`;
  return <section className="pm-panel">
    <div className="pm-panel-header"><h2><Icon size={22} aria-hidden="true" />{isPortfolio ? "نمونه‌کارها" : "گواهی‌نامه‌ها"}</h2>
      {editable && !adding && <Button variant="outline" className="pm-button pm-button--secondary" onClick={() => setAdding(true)}><Plus aria-hidden="true" />{isPortfolio ? "افزودن نمونه‌کار" : "افزودن گواهی‌نامه"}</Button>}</div>
    <div className="pm-panel-body pm-stack">
      {error && <p role="alert" className="pm-feedback pm-feedback--error">{error}</p>}
      {adding && <form className="pm-stack" onSubmit={add}><fieldset className="pm-action-fields pm-stack" disabled={pending}>
        <div className="pm-field"><label htmlFor={`${prefix}-title`}>عنوان *</label><input id={`${prefix}-title`} className="pm-input" dir="auto" required maxLength={200} value={values.title} onChange={event => setValues({ ...values, title: event.target.value })} aria-invalid={!!fields.title} aria-describedby={`${prefix}-title-error`} /><FieldError id={`${prefix}-title-error`}>{fields.title}</FieldError></div>
        {isPortfolio
          ? <div className="pm-field"><label htmlFor={`${prefix}-description`}>توضیحات</label><textarea id={`${prefix}-description`} className="pm-input" dir="auto" maxLength={4000} value={values.description} onChange={event => setValues({ ...values, description: event.target.value })} /><FieldError id={`${prefix}-description-error`}>{fields.description}</FieldError></div>
          : <div className="pm-grid">
            <div className="pm-field"><label htmlFor={`${prefix}-issuer`}>صادرکننده</label><input id={`${prefix}-issuer`} className="pm-input" dir="auto" maxLength={200} value={values.issuer} onChange={event => setValues({ ...values, issuer: event.target.value })} /><FieldError id={`${prefix}-issuer-error`}>{fields.issuer}</FieldError></div>
            <div className="pm-field"><label htmlFor={`${prefix}-date`}>تاریخ صدور</label><input id={`${prefix}-date`} className="pm-input" type="date" dir="ltr" max={todayISO()} value={values.issue_date} onChange={event => setValues({ ...values, issue_date: event.target.value })} aria-invalid={!!fields.issue_date} aria-describedby={`${prefix}-date-error`} /><FieldError id={`${prefix}-date-error`}>{fields.issue_date}</FieldError></div>
          </div>}
        <div className="pm-field"><label htmlFor={`${prefix}-url`}>لینک</label><input id={`${prefix}-url`} className="pm-input" type="url" dir="ltr" maxLength={2048} placeholder="https://" value={values.url} onChange={event => setValues({ ...values, url: event.target.value })} aria-invalid={!!fields.url} aria-describedby={`${prefix}-url-error`} /><FieldError id={`${prefix}-url-error`}>{fields.url}</FieldError></div>
        <div className="pm-actions"><Button className="pm-button" type="submit" disabled={pending || !values.title.trim()}>{pending ? "در حال ذخیره…" : "ذخیره"}</Button><Button type="button" variant="outline" className="pm-button pm-button--secondary" onClick={() => { setAdding(false); setValues(empty); setFields({}); setError(""); }}>انصراف</Button></div>
      </fieldset></form>}
      {items.length ? <ul className="pm-showcase">{items.map(item => {
        const link = safeLink(item.url);
        return <li key={item.id}>
          <h3 className="pm-section-title" dir="auto">{item.title}</h3>
          {item.lines.map(line => <p key={line} className="pm-muted" dir="auto">{line}</p>)}
          <div className="pm-actions">
            {link && <a className="pm-link" href={link} target="_blank" rel="noopener noreferrer">مشاهده<ExternalLink size={16} aria-hidden="true" /></a>}
            {editable && <Button variant="outline" className="pm-button pm-button--secondary" disabled={pending} onClick={() => setRemoving(item.id)} aria-label={`حذف ${item.title}`}><Trash2 aria-hidden="true" />حذف</Button>}
          </div>
        </li>;
      })}</ul> : !adding && <p className="pm-muted">{isPortfolio ? "نمونه‌کاری ثبت نشده است." : "گواهی‌نامه‌ای ثبت نشده است."}</p>}
    </div>
    <ConfirmDialog open={removing !== null} danger title="حذف شود؟" description="این مورد از پروفایل حذف می‌شود و قابل بازگشت نیست." confirmLabel="حذف" pending={pending} error={error} onClose={() => { if (!pending) setRemoving(null); }} onConfirm={() => void remove()} />
  </section>;
}
