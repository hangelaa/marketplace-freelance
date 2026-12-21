import assert from "node:assert/strict";
import test from "node:test";
import { Conversation } from "../lib/conversation";

const message = (id: number, is_mine = false, read_at: string | null = null) => ({
  id, body: String(id), sender: { id: 1, name: "A" }, is_mine, sent_at: "", read_at,
});

test("catch-up drains full pages from confirmed history despite live gaps and echoes", async () => {
  const chat = new Conversation();
  const queries: string[] = [];
  const pages = [[message(1)], Array.from({ length: 200 }, (_, i) => message(i + 2)), [message(205)]];
  const refresh = () => chat.sync(async query => {
    queries.push(query);
    return pages.shift()!;
  });
  await refresh();
  chat.merge([message(205)]);
  await refresh();
  assert.deepEqual(queries, ["limit=200", "limit=200&after_id=1", "limit=200&after_id=201"]);
  assert.deepEqual(chat.messages.map(m => m.id), [...Array.from({ length: 201 }, (_, i) => i + 1), 205]);
});

test("missed receipts survive late POST echoes", async () => {
  const chat = new Conversation();
  await chat.sync(async () => [message(4, true), message(5)]);
  await chat.sync(async query => {
    assert.equal(query, "limit=200&after_id=3");
    return [message(4, true, "seen"), message(5)];
  });
  chat.merge([message(4, true)]);
  assert.equal(chat.messages[0].read_at, "seen");
});

test("overlapping triggers coalesce into one trailing catch-up", async () => {
  const chat = new Conversation();
  const queries: string[] = [];
  const refresh = () => chat.sync(async query => {
    queries.push(query);
    return [message(queries.length)];
  });
  await Promise.all([refresh(), refresh(), refresh()]);
  assert.deepEqual(queries, ["limit=200", "limit=200&after_id=1"]);
});

test("a new session waits for its own results and ignores stale pages", async () => {
  const chat = new Conversation();
  const controller = new AbortController();
  const stale = chat.sync(async () => [message(9)], controller.signal);
  controller.abort();
  await chat.sync(async () => [message(1)]);
  assert.deepEqual(chat.messages.map(m => m.id), [1]);
  await stale;
});
