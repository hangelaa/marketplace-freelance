"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { marketplace, MarketplaceError, errorMessage } from "@/lib/api/marketplace";
import { subscribe, subscribeStatus, type RealtimeEvent, type RealtimeStatus } from "@/lib/realtime";

export function useResource<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: MarketplaceError | null; loading: boolean }>({ path: null, data: null, error: null, loading: true });
  const sequence = useRef(0);
  const load = useCallback(async (target: string, request: number, signal?: AbortSignal) => {
    try {
      const data = await marketplace<T>(target, signal ? { signal } : {});
      if (sequence.current === request && !signal?.aborted) setState({ path: target, data, error: null, loading: false });
      return data;
    } catch (reason) {
      if (sequence.current === request && !signal?.aborted) setState({ path: target, data: null, error: reason instanceof MarketplaceError ? reason : new MarketplaceError(errorMessage(reason), 0), loading: false });
      return null;
    }
  }, []);
  const reload = useCallback(async () => {
    const request = ++sequence.current;
    if (!path) return null;
    setState(previous => ({ ...previous, loading: true, error: null }));
    return load(path, request);
  }, [path, load]);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void load(path, ++sequence.current, controller.signal);
    return () => controller.abort();
  }, [path, load]);
  const current = state.path === path;
  return { data: current ? state.data : null, error: current ? state.error : null, loading: path !== null && (!current || state.loading), reload };
}

// Guard a dirty form without inventing draft storage. Actual server saves remain explicit.
export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const message = "تغییرات ذخیره نشده‌اند. از این صفحه خارج می‌شوید؟";
    function beforeUnload(event: BeforeUnloadEvent) { event.preventDefault(); }
    function click(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement) || target.target === "_blank" || target.hasAttribute("download")) return;
      const destination = new URL(target.href, location.href);
      if (destination.pathname === location.pathname && destination.search === location.search) return;
      if (!window.confirm(message)) { event.preventDefault(); event.stopPropagation(); }
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", click, true); };
  }, [dirty]);
}

// اتصال بلادرنگ (WebSocket): handler با هر رویداد صدا زده می‌شود؛ status وضعیت اتصال است.
// پس از هر اتصال مجدد onReconnect اجرا می‌شود تا رویدادهای از دست رفته با یک درخواست جبران شوند.
export function useRealtime(handler: (event: RealtimeEvent) => void, onReconnect?: () => void, enabled = true) {
  const handlerRef = useRef(handler);
  const reconnectRef = useRef(onReconnect);
  useEffect(() => { handlerRef.current = handler; reconnectRef.current = onReconnect; });
  const [status, setStatus] = useState<RealtimeStatus>("connecting");
  useEffect(() => enabled ? subscribe(event => handlerRef.current(event)) : undefined, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    let wasOpen: boolean | null = null;
    return subscribeStatus(next => {
      setStatus(next);
      if (next === "open" && wasOpen === false) reconnectRef.current?.();
      if (next !== "connecting") wasOpen = next === "open";
    });
  }, [enabled]);
  return status;
}

const refreshKinds = {
  workspace: ["work_submitted", "revision_requested", "project_completed", "review_received"],
  project: ["proposal_received", "proposal_accepted", "proposal_rejected", "project_completed"],
  projects: ["proposal_received", "work_submitted", "project_completed"],
  proposals: ["proposal_accepted", "proposal_rejected", "project_completed"],
  workspaces: ["proposal_accepted", "message_received", "work_submitted", "revision_requested", "project_completed", "review_received"],
};

export function useMarketplaceRefresh(view: keyof typeof refreshKinds, refresh: () => void, projectId?: number, enabled = true) {
  useRealtime(event => {
    if (event.type !== "notification.new") return;
    if (projectId !== undefined && event.notification.project?.id !== projectId) return;
    if (refreshKinds[view].includes(event.notification.kind)) refresh();
  }, refresh, enabled);
}
