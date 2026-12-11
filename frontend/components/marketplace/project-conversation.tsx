"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { marketplace, errorMessage } from "@/lib/api/marketplace";
import { dateText } from "@/lib/marketplace";
import type { ProjectMessage, Results } from "@/types/marketplace";
import { LoadingState } from "./primitives";
import { useUnsavedChanges } from "./hooks";

export function ProjectConversation({ projectId, canSend, active }: { projectId: number; canSend: boolean; active: boolean }) {
  const [messages, setMessages] = useState<ProjectMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const previousLast = useRef<number | null>(null);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await marketplace<Results<ProjectMessage>>(`projects/${projectId}/messages/?limit=200`, { signal });
      if (signal?.aborted) return;
      setMessages(previous => {
        const merged = new Map(previous.map(message => [message.id, message]));
        data.results.forEach(message => merged.set(message.id, message));
        return [...merged.values()].sort((a, b) => a.id - b.id);
      });
      setError("");
      window.dispatchEvent(new Event("peyvand:unread-changed"));
    } catch (reason) { if (!signal?.aborted) setError(errorMessage(reason)); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [projectId]);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    let reading = false;
    async function read() {
      if (document.visibilityState !== "visible" || reading) return;
      reading = true;
      try { await refresh(controller.signal); } finally { reading = false; }
    }
    void read();
    const timer = window.setInterval(() => void read(), 8000);
    document.addEventListener("visibilitychange", read);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", read); };
  }, [refresh, active]);
  const lastId = messages.at(-1)?.id ?? null;
  useEffect(() => {
    const node = list.current;
    if (node && previousLast.current !== lastId) {
      if (previousLast.current === null || node.scrollHeight - node.scrollTop - node.clientHeight < 180) node.scrollTop = node.scrollHeight;
      previousLast.current = lastId;
    }
  }, [lastId]);
  useUnsavedChanges(!!body.trim());
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend || busy.current || !body.trim()) return;
    busy.current = true; setPending(true); setSendError("");
    try {
      const data = await marketplace<{ message: ProjectMessage }>(`projects/${projectId}/messages/`, { method: "POST", body: JSON.stringify({ body: body.trim() }) });
      setMessages(previous => [...previous.filter(message => message.id !== data.message.id), data.message].sort((a, b) => a.id - b.id));
      setBody("");
      await refresh();
      requestAnimationFrame(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; });
    } catch (reason) { setSendError(`${errorMessage(reason)} پیش از ارسال دوباره، گفتگو را تازه‌سازی کن و ثبت پیام را بررسی کن.`); }
    finally { busy.current = false; setPending(false); }
  }
  return <section className="pm-panel" aria-labelledby="conversation-title"><div className="pm-panel-header"><div><h2 id="conversation-title">گفتگوی پروژه</h2><p className="pm-muted">فقط بین تو و همکارت · به‌روزرسانی خودکار هنگام باز بودن گفتگو</p></div><Button className="pm-button pm-button--secondary" variant="outline" disabled={pending} onClick={() => void refresh()}><RefreshCw aria-hidden="true" />تازه‌سازی</Button></div>
    <div className="pm-panel-body pm-stack">
      <p className="pm-field-hint">در ورود، حداکثر ۲۰۰ پیام اخیر نمایش داده می‌شود. پیام‌ها با باز شدن گفتگو خوانده می‌شوند.</p>
      {error && <p className="pm-feedback pm-feedback--error" role="alert">{error}</p>}
      {loading ? <LoadingState /> : <div className="pm-message-list" ref={list} role="log" aria-label="پیام‌های پروژه" aria-live="polite" aria-relevant="additions">{messages.length ? messages.map(message => <article key={message.id} className={`pm-message${message.is_mine ? " pm-message--mine" : ""}`}><Link className="pm-link" href={`/users/${message.sender.id}/`}>{message.is_mine ? "شما" : message.sender.name}</Link><p className="pm-text" dir="auto">{message.body}</p><p className="pm-field-hint">{dateText(message.sent_at)} · {new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(new Date(message.sent_at))}{message.is_mine && ` · ${message.read_at ? "خوانده‌شده" : "ارسال‌شده"}`}</p></article>) : <p className="pm-muted">گفتگو را با اولین پیام شروع کن.</p>}</div>}
      {sendError && <p className="pm-feedback pm-feedback--error" role="alert">{sendError}</p>}
      {canSend && <form onSubmit={send} className="pm-stack"><div className="pm-field"><label htmlFor="message-body">پیام جدید</label><textarea id="message-body" className="pm-input" dir="auto" rows={3} maxLength={2000} required disabled={pending} value={body} onChange={event => setBody(event.target.value)} placeholder="درباره مسیر انجام پروژه صحبت کن…" /></div><div className="pm-actions"><Button className="pm-button" type="submit" disabled={pending || loading || !body.trim()}><Send aria-hidden="true" />{pending ? "در حال ارسال…" : "ارسال پیام"}</Button></div></form>}
    </div>
  </section>;
}
