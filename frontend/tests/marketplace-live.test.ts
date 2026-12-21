import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToString } from "react-dom/server";
import * as hooks from "../components/marketplace/hooks";

// Run the hook's effects against the real shared transport without a browser.
test("marketplace views filter notifications by kind and project and catch up on reconnect", t => {
  const effects: React.EffectCallback[] = [];
  t.mock.method(React, "useEffect", (effect: React.EffectCallback) => effects.push(effect));
  let socket: WebSocket;
  class Socket {
    constructor() { socket = this as unknown as WebSocket; }
    close() {}
  }
  const originals = { WebSocket, window: globalThis.window, location: globalThis.location };
  Object.assign(globalThis, { WebSocket: Socket, location: { hostname: "localhost" }, window: {
    setInterval() {}, clearInterval() {}, clearTimeout() {}, setTimeout(fn: () => void) { fn(); },
  } });
  t.after(() => { cleanups.forEach(fn => fn?.()); Object.assign(globalThis, originals); });
  let count = 0;
  const lists = { projects: 0, proposals: 0 };
  const details = { workspace: 0, project: 0 };
  function View() {
    hooks.useMarketplaceRefresh("workspaces", () => { count++; });
    hooks.useMarketplaceRefresh("projects", () => { lists.projects++; });
    hooks.useMarketplaceRefresh("proposals", () => { lists.proposals++; });
    hooks.useMarketplaceRefresh("workspace", () => { details.workspace++; }, 1);
    hooks.useMarketplaceRefresh("project", () => { details.project++; }, 1);
    return null;
  }
  function AdminView() {
    hooks.useMarketplaceRefresh("project", () => assert.fail("admin refresh"), 1, false);
    return null;
  }
  renderToString(React.createElement(AdminView));
  effects.splice(0).forEach(effect => effect());
  assert.equal(Boolean(socket!), false, "admin must not open a socket");
  renderToString(React.createElement(View));
  const cleanups = effects.map(effect => effect());
  function notify(kind: string, id = 1) {
    socket.onmessage!(new MessageEvent("message", { data: JSON.stringify({ type: "notification.new", notification: { kind, project: { id } } }) }));
  }
  socket!.onopen!(new Event("open"));
  notify("proposal_rejected");
  assert.equal(count, 0);
  notify("proposal_accepted");
  notify("message_received");
  notify("project_completed");
  notify("proposal_received");
  assert.equal(count, 3);
  assert.deepEqual(lists, { projects: 2, proposals: 3 });
  assert.deepEqual(details, { workspace: 1, project: 4 });
  notify("revision_requested", 2);
  notify("proposal_received", 2);
  notify("review_received");
  assert.deepEqual(details, { workspace: 2, project: 4 });
  socket!.onclose!({ code: 1006 } as CloseEvent);
  socket!.onopen!(new Event("open"));
  assert.equal(count, 6);
  assert.deepEqual(lists, { projects: 4, proposals: 4 });
  assert.deepEqual(details, { workspace: 3, project: 5 });
});
