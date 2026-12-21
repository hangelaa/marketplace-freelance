import { createServer } from "node:http";
import { test, expect } from "@playwright/test";

// Run against an isolated Next server with DJANGO_API_ORIGIN=http://127.0.0.1:18421.
test.skip(process.env.ADMIN_FIXTURE !== "1", "Requires the isolated account fixture");
const server = createServer((req, res) => {
  const userType = req.headers.cookie?.includes("sessionid=admin") ? "Admin" : "Regular";
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(req.url === "/api/auth/me/"
    ? { email: "test@example.test", name: "Fixture", userType, dashboardPreference: "employer" }
    : { results: [], total: 0, page: 1, page_size: 10 }));
});
test.beforeAll(() => new Promise<void>(resolve => server.listen(18421, "127.0.0.1", resolve)));
test.afterAll(() => { server.close(); });

test("admin workspace allows browsing without participation or live counters", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "sessionid", value: "admin", url: baseURL! }]);
  const forbidden: string[] = [];
  page.on("request", req => { if (/\/marketplace\/(my|profile)\//.test(req.url())) forbidden.push(req.url()); });
  await page.routeWebSocket(/\/ws\//, ws => { forbidden.push(ws.url()); });
  await page.goto("/welcome/");
  await expect(page.getByRole("heading", { name: "حساب مدیر" })).toBeVisible();
  await expect(page.locator("nav a")).toHaveCount(2);
  await page.locator('nav a[href="/projects/"]').click();
  await expect(page.getByRole("searchbox")).toBeVisible();
  await expect(page.locator('a[href^="/my/"]')).toHaveCount(0);
  await page.goto("/profile/");
  await expect(page).toHaveURL(/\/home\/$/);
  expect(forbidden).toEqual([]);
});

test("admin can read project details without proposal UI", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "sessionid", value: "admin", url: baseURL! }]);
  await page.route("**/api/marketplace/projects/7/", route => route.fulfill({ json: {
    id: 7, title: "Sample project", owner: { id: 2, name: "Owner" }, status: "Open",
    categories: [], skills: [], is_owner: false, can_submit_proposal: false, my_proposal: null,
  } }));
  await page.goto("/projects/7/");
  await expect(page.getByRole("heading", { name: "Sample project" })).toBeVisible();
  await expect(page.getByText(/ارسال پیشنهاد/)).toHaveCount(0);
});

test("regular browsing retains member navigation and unread requests", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "sessionid", value: "regular", url: baseURL! }]);
  const unread = page.waitForRequest("**/api/marketplace/my/unread/");
  await page.routeWebSocket(/\/ws\//, () => {});
  await page.goto("/projects/");
  await expect(page.locator('nav a[href="/profile/"]')).toBeVisible();
  await expect(page.locator('main a[href="/my/proposals/"]')).toBeVisible();
  await unread;
});
