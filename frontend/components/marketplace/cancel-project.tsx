"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { marketplace, errorMessage } from "@/lib/api/marketplace";
import { ConfirmDialog } from "./primitives";

export function CancelProject({ projectId, onRefresh }: { projectId: number; onRefresh: () => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  async function cancel() {
    if (busy.current) return;
    busy.current = true; setPending(true); setError("");
    try {
      if (!applied) {
        await marketplace(`projects/${projectId}/cancel/`, { method: "POST", body: "{}" });
        setApplied(true);
      }
      if (await onRefresh()) setOpen(false);
      else setError("وضعیت تازه دریافت نشد. دوباره تازه‌سازی کن؛ درخواست لغو تکرار نمی‌شود.");
    } catch (reason) {
      setError(errorMessage(reason));
      // A timed-out write may have committed; refresh before offering another decision.
      setApplied(true);
    } finally { busy.current = false; setPending(false); }
  }
  return <><Button type="button" className="pm-button pm-button--secondary" variant="outline" disabled={pending} onClick={() => { setOpen(true); setError(""); }}>لغو پروژه</Button><ConfirmDialog open={open} title="پروژه لغو شود؟" description="پروژه به وضعیت نهایی لغوشده می‌رود و پیشنهادهای در انتظار رد می‌شوند. این عملیات قابل بازگشت نیست." danger confirmLabel={applied ? "تازه‌سازی وضعیت" : "تأیید لغو پروژه"} error={error} pending={pending} onConfirm={() => void cancel()} onClose={() => { if (!pending) setOpen(false); }} /></>;
}
