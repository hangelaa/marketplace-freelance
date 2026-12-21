"use client";
import Link from "next/link";
import { Conversation } from "@/lib/conversation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Check, CheckCheck, MessageCircle, RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { marketplace, errorMessage } from "@/lib/api/marketplace";
import { dateText } from "@/lib/marketplace";
import type { ProjectMessage, Results } from "@/types/marketplace";
import { LoadingState } from "./primitives";
import { useRealtime, useUnsavedChanges } from "./hooks";

type Props = { projectId: number; party: { id: number; name: string }; canSend: boolean; active: boolean };
const clock = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" });

export function ProjectConversation(props: Props) {
  return <ConversationPanel key={props.projectId} {...props} />;
}

function ConversationPanel({ projectId, party, canSend, active }: Props) {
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
  const followLatest = useRef(true);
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
    if (active && node && followLatest.current) node.scrollTop = node.scrollHeight;
  }, [active, lastId, loading]);
  useUnsavedChanges(!!body.trim());
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend || busy.current || !body.trim()) return;
    busy.current = true; setPending(true); setSendError("");
    try {
      const data = await marketplace<{ message: ProjectMessage }>(`projects/${projectId}/messages/`, { method: "POST", body: JSON.stringify({ body: body.trim() }) });
      followLatest.current = true;
      merge(data.message);
      setBody("");
      requestAnimationFrame(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; });
    } catch (reason) { setSendError(`${errorMessage(reason)} پیش از ارسال دوباره، گفتگو را تازه‌سازی کن و ثبت پیام را بررسی کن.`); }
    finally { busy.current = false; setPending(false); }
  }
  return <section className="pm-panel pm-chat" aria-labelledby="conversation-title">
    <header className="pm-chat-head">
      <Link href={`/users/${party.id}/`}><span className="pm-avatar" aria-hidden="true">{Array.from(party.name.trim())[0]}</span><bdi id="conversation-title">{party.name}</bdi></Link>
      <span className={`pm-live pm-live--${live}`} role="status">{live === "open" ? "اتصال زنده" : live === "connecting" ? "در حال اتصال…" : "در حال اتصال مجدد…"}</span>
      <Button variant="ghost" title="تازه‌سازی گفتگو" aria-label="تازه‌سازی گفتگو" disabled={pending} onClick={() => void refresh()}><RefreshCw aria-hidden="true" /></Button>
    </header>
      {error && <p className="pm-feedback pm-feedback--error" role="alert">{error}</p>}
      <div className="pm-message-list" ref={list} role="log" aria-label="پیام‌های پروژه" aria-live="polite" aria-relevant="additions" onScroll={({ currentTarget: el }) => {
        followLatest.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
      }}>
        {loading ? <LoadingState /> : messages.length ? messages.map((message, index) => {
          const date = dateText(message.sent_at);
          const Receipt = message.read_at ? CheckCheck : Check;
          return <div key={message.id} className="pm-chat-row">
            {(!index || date !== dateText(messages[index - 1].sent_at)) && <span className="pm-chat-date">{date}</span>}
            <article aria-label={message.is_mine ? "شما" : message.sender.name} className={`pm-message${message.is_mine ? " pm-message--mine" : ""}`}>
              <p dir="auto">{message.body}</p>
              <footer><time dateTime={message.sent_at}>{clock.format(new Date(message.sent_at))}</time>
                {message.is_mine && <Receipt size={16} role="img" aria-label={message.read_at ? "خوانده‌شده" : "ارسال‌شده"} />}
              </footer>
            </article>
          </div>;
        }) : !error && <div className="pm-chat-empty"><MessageCircle aria-hidden="true" />{canSend ? "اولین پیام را بفرست" : "هنوز پیامی نیست"}</div>}
      </div>
      {sendError && <p className="pm-feedback pm-feedback--error" role="alert">{sendError}</p>}
      {canSend && <form onSubmit={send} className="pm-composer">
        <textarea id="message-body" aria-label="پیام جدید" className="pm-input" dir="auto" rows={1} maxLength={2000} required readOnly={pending} value={body} onChange={event => setBody(event.target.value)} placeholder="پیام بنویس…"
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
              event.preventDefault();
              if (!loading) event.currentTarget.form?.requestSubmit();
            }
          }} />
        <Button type="submit" title="ارسال پیام" aria-label={pending ? "در حال ارسال…" : "ارسال پیام"} disabled={pending || loading || !body.trim()}><Send aria-hidden="true" /></Button>
      </form>}
  </section>;
}
