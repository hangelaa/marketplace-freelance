import test from "node:test";
import * as auth from "../lib/api/auth";
import { proxyAuth } from "../lib/auth/proxy";
import assert from "node:assert/strict";
import { initialDashboard, parseOnboardingRole, registrationDestination } from "../lib/auth/onboarding";

test("onboarding accepts only the two UI intents, never database privileges", () => {
  assert.equal(parseOnboardingRole("employer"), "employer");
  assert.equal(parseOnboardingRole("freelancer"), "freelancer");
  for (const value of [undefined, null, "Admin", "Regular", "Employer", ["employer"], "//evil.test"]) {
    assert.equal(parseOnboardingRole(value), null);
  }
});

test("registration requires login and never navigates directly to protected welcome", () => {
  assert.equal(registrationDestination(), "/login/?registered=1");
});

test("registration sends the preference but not password confirmation", async (t) => {
  Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "csrftoken=test" } });
  t.after(() => { Reflect.deleteProperty(globalThis, "document"); });
  let body: unknown;
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    if (init.body) body = JSON.parse(String(init.body));
    return Response.json({ ok: true });
  });
  const fields = { fullName: "Test User", email: "test@example.test", password: "example" };
  await auth.register({ ...fields, confirmPassword: fields.password }, "employer");
  assert.deepEqual(body, { ...fields, dashboardPreference: "employer" });
});

test("dashboard changes use the same-origin CSRF proxy", async (t) => {
  Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "csrftoken=test" } });
  t.after(() => { Reflect.deleteProperty(globalThis, "document"); });
  let upstream: Request | undefined;
  t.mock.method(globalThis, "fetch", async (path: string, init: RequestInit) => {
    if (path === "/api/auth/csrf/") return Response.json({ ok: true });
    const request = new Request(`http://localhost:3000${path}`, init);
    request.headers.set("origin", "http://localhost:3000");
    return proxyAuth(request, path.split("/")[3], async (url, options) => {
      upstream = new Request(url, options);
      return Response.json({ ok: true });
    });
  });
  await auth.saveDashboard("freelancer");
  assert.ok(upstream);
  assert.equal(new URL(upstream.url).pathname, "/api/auth/dashboard-preference/");
  assert.equal(upstream.headers.get("x-csrftoken"), "test");
  assert.deepEqual(await upstream.json(), { dashboardPreference: "freelancer" });
});

test("server dashboard beats stale storage; missing or invalid values use local fallback", (t) => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => key === "peyvand:dashboard:a@example.test" ? "employer" : null,
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, "localStorage"); });
  assert.equal(initialDashboard("a@example.test", "freelancer"), "freelancer");
  assert.equal(initialDashboard("A@example.test", null), "employer");
  assert.equal(initialDashboard("a@example.test", "Admin"), "employer");
  assert.equal(initialDashboard("b@example.test", undefined), null);
});
