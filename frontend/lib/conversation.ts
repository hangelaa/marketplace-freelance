import type { ProjectMessage } from "@/types/marketplace";

type FetchPage = (query: string) => Promise<ProjectMessage[]>;
const limit = 200;

export class Conversation {
  messages: ProjectMessage[] = [];
  // Only ordered GET pages confirm coverage; socket and POST ids can skip gaps.
  private cursor?: number;

  merge(page: ProjectMessage[]) {
    const byId = new Map(this.messages.map(m => [m.id, m]));
    for (const message of page) {
      if (!message.read_at && byId.get(message.id)?.read_at) continue;
      byId.set(message.id, message);
    }
    this.messages = [...byId.values()].sort((a, b) => a.id - b.id);
  }

  private running?: Promise<void>;
  private queued?: () => Promise<void>;

  sync(fetchPage: FetchPage, signal?: AbortSignal) {
    this.queued = () => this.catchUp(fetchPage, signal);
    return this.running ??= this.drain();
  }

  private async drain() {
    try {
      while (this.queued) {
        const next = this.queued;
        this.queued = undefined;
        try { await next(); }
        catch (error) { if (!this.queued) throw error; }
      }
    } finally { this.running = undefined; }
  }

  private async catchUp(fetchPage: FetchPage, signal?: AbortSignal) {
    // Revisit only the pending outgoing suffix: a receipt may have arrived offline.
    const pending = this.messages.find(m => m.is_mine && !m.read_at);
    let after = this.cursor;
    if (pending && after !== undefined) after = Math.min(after, pending.id - 1);
    while (true) {
      const page = await fetchPage(`limit=${limit}` + (after === undefined ? "" : `&after_id=${after}`));
      if (signal?.aborted) return;
      this.merge(page);
      const last = page.at(-1)?.id ?? 0;
      this.cursor = Math.max(this.cursor ?? 0, last);
      if (after === undefined || page.length < limit || last <= after) return;
      after = last;
    }
  }
}
