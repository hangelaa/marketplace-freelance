"use client";
import type { AppNotification, ProjectMessage } from "@/types/marketplace";

/** رویدادهایی که بک‌اند روی WebSocket می‌فرستد (backend/marketplace/realtime.py). */
export type RealtimeEvent =
  | { type: "ready" }
  | { type: "pong" }
  | { type: "message.new"; project_id: number; message: ProjectMessage }
  | { type: "message.read"; project_id: number }
  | { type: "unread.changed" }
  | { type: "notification.new"; notification: AppNotification }
  | { type: "notification.read"; unread_count: number };
export type RealtimeStatus = "connecting" | "open" | "closed";
type Listener = (event: RealtimeEvent) => void;
type StatusListener = (status: RealtimeStatus) => void;

const listeners = new Set<Listener>();
const statusListeners = new Set<StatusListener>();
let socket: WebSocket | null = null;
let status: RealtimeStatus = "closed";
let retry = 0;
let reconnectTimer: number | undefined;
let pingTimer: number | undefined;
let stopped = false; // پس از رد شدن احراز هویت (4401/4403) دوباره تلاش نمی‌کنیم

function socketUrl() {
  const configured = process.env.NEXT_PUBLIC_REALTIME_URL;
  if (configured) return configured;
  // بک‌اند Django روی پورت 8000 همان میزبان؛ همان hostname تا کوکی نشست همراه اتصال برود
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:8000/ws/`;
}

function setStatus(next: RealtimeStatus) {
  status = next;
  statusListeners.forEach(listener => listener(next));
}

function connect() {
  if (socket || stopped || typeof window === "undefined") return;
  setStatus("connecting");
  const ws = new WebSocket(socketUrl());
  socket = ws;
  ws.onopen = () => {
    retry = 0;
    setStatus("open");
    pingTimer = window.setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" })); }, 25_000);
  };
  ws.onmessage = message => {
    let event: RealtimeEvent;
    try { event = JSON.parse(message.data); } catch { return; }
    if (event && typeof event.type === "string") listeners.forEach(listener => listener(event));
  };
  ws.onclose = close => {
    window.clearInterval(pingTimer);
    socket = null;
    setStatus("closed");
    if (close.code === 4401 || close.code === 4403) { stopped = true; return; }
    if (listeners.size + statusListeners.size === 0) return;
    const delay = Math.min(30_000, 1000 * 2 ** retry++); // ۱، ۲، ۴ … حداکثر ۳۰ ثانیه
    reconnectTimer = window.setTimeout(connect, delay);
  };
}

function release() {
  if (listeners.size + statusListeners.size > 0) return;
  window.clearTimeout(reconnectTimer);
  socket?.close(1000);
}

/** گوش دادن به رویدادها؛ اولین مشترک اتصال را باز می‌کند. خروجی: تابع لغو اشتراک. */
export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  connect();
  return () => { listeners.delete(listener); release(); };
}

/** وضعیت اتصال (connecting/open/closed)؛ بلافاصله وضعیت فعلی را هم اعلام می‌کند. */
export function subscribeStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  listener(status);
  connect();
  return () => { statusListeners.delete(listener); release(); };
}
