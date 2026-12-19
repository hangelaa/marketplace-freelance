import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isAllowedRoute } from "../lib/api/marketplace-proxy";

// همه‌ی مسیرهای API در backend/marketplace/urls.py؛ <int:...> با 1 جایگزین می‌شود
const urls = readFileSync(new URL("../../backend/marketplace/urls.py", import.meta.url), "utf8");
const backendPaths = [...urls.matchAll(/path\("([^"]+)"/g)].map(match => match[1].replace(/<int:\w+>/g, "1"));

test("every backend marketplace route is reachable through the frontend proxy", () => {
  assert.ok(backendPaths.length > 20);
  const unreachable = backendPaths.filter(path => !["GET", "POST", "PUT"].some(method => isAllowedRoute(path, method)));
  assert.deepEqual(unreachable, []);
});

test("profile pages can read and save the profile", () => {
  assert.equal(isAllowedRoute("profile/", "GET"), true);
  assert.equal(isAllowedRoute("profile/", "PUT"), true);
  assert.equal(isAllowedRoute("users/1/", "GET"), true);
});

test("unknown routes and methods stay blocked", () => {
  assert.equal(isAllowedRoute("admin/", "GET"), false);
  assert.equal(isAllowedRoute("profile/", "DELETE"), false);
  assert.equal(isAllowedRoute("my/notifications/read/", "GET"), false);
});
