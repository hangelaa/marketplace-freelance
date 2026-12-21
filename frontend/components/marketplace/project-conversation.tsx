"use client";
import Link from "next/link";
import { Conversation } from "@/lib/conversation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { marketplace, errorMessage } from "@/lib/api/marketplace";
import { dateText } from "@/lib/marketplace";
import type { ProjectMessage, Results } from "@/types/marketplace";
import { LoadingState } from "./primitives";
import { useRealtime, useUnsavedChanges } from "./hooks";

type Props = { projectId: number; canSend: boolean; active: boolean };

export function ProjectConversation(props: Props) {
  return <ConversationPanel key={props.projectId} {...props} />;
}

function ConversationPanel({ projectId, canSend, active }: Props) {
  const [chat] = useState(() => new Conversation());
  const session = useRef<AbortController | null>(null);
  const [messages, setMessages] = useState<ProjectMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const previousLast = useRef<number | null>(null);
  const refresh = useCallback(async () => {
    const signal = session.current?.signal;
    if (!signal || signal.aborted || document.visibilityState !== "visible") return;
    try {
      await chat.sync(async query => {
        signal.throwIfAborted();
        const data = await marketplace<Results<ProjectMessage>>(`projects/${projectId}/messages/?${query}`, { signal });
        return data.results;
      }, signal);
      if (signal.aborted) return;
      setMessages(chat.messages);
      setError("");
      window.dispatchEvent(new Event("peyvand:unread-changed"));
    } catch (reason) { if (!signal.aborted) setError(errorMessage(reason)); }
    finally { if (!signal.aborted) setLoading(false); }
  }, [chat, projectId]);
  function merge(message: ProjectMessage) {
    chat.merge([message]);
    setMessages(chat.messages);
  }
  const live = useRealtime(event => {
    if (event.type === "message.new" && event.project_id === projectId) {
      merge(event.message);
      if (!event.message.is_mine) void refresh();
    }
    if (event.type === "message.read" && event.project_id === projectId) void refresh();
  }, refresh);
  useEffect(() => {
    if (!active) return;
    function visibilityChanged() {
      session.current?.abort();
      if (document.visibilityState !== "visible") return;
      session.current = new AbortController();
      void refresh();
    }
    visibilityChanged();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      session.current?.abort();
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [active, refresh]);
  useEffect(() => {
    if (!active || live === "open") return;
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => window.clearInterval(timer);
  }, [active, live, refresh]);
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
      merge(data.message);
      setBody("");
      requestAnimationFrame(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; });
    } catch (reason) { setSendError(`${errorMessage(reason)} پیش از ارسال دوباره، گفتگو را تازه‌سازی کن و ثبت پیام را بررسی کن.`); }
    finally { busy.current = false; setPending(false); }
  }
  return <section className="pm-panel" aria-labelledby="conversation-title"><div className="pm-panel-header"><div><h2 id="conversation-title">گفتگوی پروژه</h2><p className="pm-muted">فقط بین تو و همکارت · <span className={`pm-live pm-live--${live}`} role="status">{live === "open" ? "اتصال زنده" : live === "connecting" ? "در حال اتصال…" : "اتصال زنده قطع است؛ تلاش دوباره…"}</span></p></div><Button className="pm-button pm-button--secondary" variant="outline" disabled={pending} onClick={() => void refresh()}><RefreshCw aria-hidden="true" />تازه‌سازی</Button></div>
    <div className="pm-panel-body pm-stack">
      <p className="pm-field-hint">در ورود، حداکثر ۲۰۰ پیام اخیر نمایش داده می‌شود. پیام‌ها با باز شدن گفتگو خوانده می‌شوند.</p>
      {error && <p className="pm-feedback pm-feedback--error" role="alert">{error}</p>}
      {loading ? <LoadingState /> : <div className="pm-message-list" ref={list} role="log" aria-label="پیام‌های پروژه" aria-live="polite" aria-relevant="additions">{messages.length ? messages.map(message => <article key={message.id} className={`pm-message${message.is_mine ? " pm-message--mine" : ""}`}><Link className="pm-link" href={`/users/${message.sender.id}/`}>{message.is_mine ? "شما" : message.sender.name}</Link><p className="pm-text" dir="auto">{message.body}</p><p className="pm-field-hint">{dateText(message.sent_at)} · {new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(new Date(message.sent_at))}{message.is_mine && ` · ${message.read_at ? "خوانده‌شده" : "ارسال‌شده"}`}</p></article>) : <p className="pm-muted">گفتگو را با اولین پیام شروع کن.</p>}</div>}
      {sendError && <p className="pm-feedback pm-feedback--error" role="alert">{sendError}</p>}
      {canSend && <form onSubmit={send} className="pm-stack"><div className="pm-field"><label htmlFor="message-body">پیام جدید</label><textarea id="message-body" className="pm-input" dir="auto" rows={3} maxLength={2000} required disabled={pending} value={body} onChange={event => setBody(event.target.value)} placeholder="درباره مسیر انجام پروژه صحبت کن…" /></div><div className="pm-actions"><Button className="pm-button" type="submit" disabled={pending || loading || !body.trim()}><Send aria-hidden="true" />{pending ? "در حال ارسال…" : "ارسال پیام"}</Button></div></form>}
    </div>
  </section>;
}
