/**
 * Rendered Team and invitation UI regressions. LOCALHOST + SYNTHETIC APIs ONLY.
 * FLOWDOCS_TEST_START_VITE=1 FLOWDOCS_TEST_BASE_URL=http://127.0.0.1:3103 \
 *   CHROMIUM_EXECUTABLE=/tmp/chromium node qa/team-browser.mjs
 * No real email, account access, invitation or production request is allowed.
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import superjson from "superjson";
import { emptyConciergeSession } from "./fixtures/concierge-empty.mjs";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); }
catch {
  const modules = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
  if (!modules) throw new Error("Provide Playwright or CODEX_PRIMARY_RUNTIME_NODE_MODULES.");
  ({ chromium } = createRequire(path.join(modules, "package.json"))("playwright"));
}
const base = new URL(process.env.FLOWDOCS_TEST_BASE_URL || "http://127.0.0.1:3103");
assert(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname), "This synthetic harness only permits localhost.");
const output = process.env.FLOWDOCS_TEST_OUTPUT || "/tmp/flowdocs-team-browser";
await mkdir(output, { recursive: true });
const inviteToken = "a".repeat(64);
let actorId = 801, selectedOwner = 801, role = "owner", authenticated = true, inviteState = "valid", delivery = "failed";
let nextId = 25;
const time = new Date("2026-12-13T12:00:00Z");
const future = new Date(Date.now() + 7 * 86400000), expired = new Date(Date.now() - 86400000);
const members = [
  { id: 11, name: "Active Member", email: "active@example.invalid", role: "member", inviteStatus: "active", acceptedAt: time, revokedAt: null, deliveryStatus: "sent", createdAt: time },
  { id: 12, name: "Pending Member", email: "pending@example.invalid", role: "member", inviteStatus: "invited", acceptedAt: null, revokedAt: null, deliveryStatus: "sent", inviteExpiresAt: future, createdAt: time },
  { id: 13, name: "Expired Member", email: "expired@example.invalid", role: "member", inviteStatus: "invited", acceptedAt: null, revokedAt: null, deliveryStatus: "sent", inviteExpiresAt: expired, createdAt: time },
  { id: 14, name: "Removed Member", email: "removed@example.invalid", role: "member", inviteStatus: "active", acceptedAt: time, revokedAt: time, deliveryStatus: "sent", createdAt: time },
];
const calls = [], unexpected = [], errors = [], checks = [];
const result = data => ({ result: { data: superjson.serialize(data) } });
const fail = (message, procedure, code = "BAD_REQUEST") => ({ error: superjson.serialize({ message, code: -32600, data: { code, httpStatus: 400, path: procedure } }) });
function user() {
  return authenticated ? { id: actorId, workspaceScopeId: selectedOwner, openId: `google:synthetic-${actorId}`, name: actorId === 801 ? "QA Owner" : "QA Member", email: actorId === 803 ? "wrong@example.invalid" : "member@example.invalid", loginMethod: "google", role: "user", createdAt: time, updatedAt: time, lastSignedIn: time } : null;
}
function respond(procedure, input, headers) {
  calls.push({ procedure, input, scope: headers["x-flowdocs-workspace"] });
  switch (procedure) {
    case "auth.me": return result(user());
    case "auth.logout": authenticated = false; return result({ success: true });
    case "team.current": return result({ ownerId: selectedOwner, role, ownerName: "QA Owner", canManageTeam: role === "owner", canManageSettings: role !== "member" });
    case "team.workspaces": return result({ selectedOwnerId: selectedOwner, choices: actorId === 801 ? [{ ownerId: 801, name: "QA shared workspace", role: "owner" }] : [{ ownerId: actorId, name: "QA personal workspace", role: "owner" }, { ownerId: 801, name: "QA shared workspace", role: "member" }] });
    case "team.selectWorkspace": selectedOwner = input.ownerId; role = selectedOwner === actorId ? "owner" : "member"; return result({ actorId, ownerId: selectedOwner });
    case "team.list": return result(members);
    case "team.invite": {
      const id = nextId++;
      members.push({ id, ...input, inviteStatus: "invited", acceptedAt: null, revokedAt: null, deliveryStatus: delivery, inviteExpiresAt: future, createdAt: time });
      return result({ id, ...input, deliveryStatus: delivery, inviteExpiresAt: future, inviteUrl: new URL(`/team/invite/${inviteToken}`, base).href });
    }
    case "team.resend": {
      const member = members.find(row => row.id === input.id);
      Object.assign(member, { inviteStatus: "invited", acceptedAt: null, revokedAt: null, deliveryStatus: "sent", inviteExpiresAt: future });
      return result({ ...member, inviteUrl: new URL(`/team/invite/${inviteToken}`, base).href });
    }
    case "team.revoke": members.find(row => row.id === input.id).revokedAt = new Date(); return result({ revoked: true });
    case "team.updateRole": members.find(row => row.id === input.id).role = input.role; return result({ updated: true });
    case "team.preview": return inviteState === "expired" ? fail("This invitation is invalid, expired or already used. Ask the workspace owner for a new invitation.", procedure, "NOT_FOUND") : result({ workspaceName: "QA shared workspace", email: "me…@example.invalid", role: "member", expiresAt: future });
    case "team.accept": {
      if (actorId === 803) return fail("Sign in with the verified Google account for the email address that received this invitation.", procedure, "FORBIDDEN");
      selectedOwner = 801; role = "member";
      return result({ actorId, ownerId: 801, workspaceName: "QA shared workspace" });
    }
    case "workspace.preferences": return result({ workspaceName: selectedOwner === 801 ? "QA shared workspace" : "QA personal workspace", organizationName: "QA Studio", sendingPaused: false });
    case "subscriptions.status": return result({ active: true, planId: "business", usage: { sent: 0, limit: 150 }, hasBillingAccount: role === "owner" });
    case "subscriptions.ownerTest": return result(false);
    case "subscriptions.trial": return result({ eligible: false, limit: 3, remaining: 0, recipients: 2 });
    case "kai.available": return result({ configured: true, limit: 250, used: 0, tier: "business" });
    case "kaiConcierge.recent": return result([]);
    case "kaiConcierge.open": return result(emptyConciergeSession(`${actorId}${selectedOwner}`,input));
    case "notifications.list": case "documents.list": case "templates.list": case "contacts.list": return result([]);
    case "brandKit.get": return result({ companyName: "QA Studio", monogram: "QA", color: "navy", style: "round", establishedYear: "", curvedText: false, border: "double", sealCenter: "monogram", showLogo: false, showSeal: false, logo: null });
    default: unexpected.push(procedure); return fail(`Unexpected synthetic API operation: ${procedure}`, procedure);
  }
}
let vite;
if (process.env.FLOWDOCS_TEST_START_VITE === "1") {
  const { createServer } = await import("vite");
  vite = await createServer({ server: { host: base.hostname, port: Number(base.port), strictPort: true, open: false } });
  await vite.listen();
}
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
await context.route("**/*", async route => {
  const request = route.request(), url = new URL(request.url());
  if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
  if (url.origin !== base.origin) return route.abort();
  if (url.pathname.startsWith("/api/trpc/")) {
    const procedures = decodeURIComponent(url.pathname.slice("/api/trpc/".length)).split(",");
    const raw = request.method() === "GET" ? url.searchParams.get("input") : request.postData();
    const input = raw ? JSON.parse(raw) : {}, batch = url.searchParams.get("batch") === "1";
    const responses = procedures.map((procedure, i) => { const wrapped = batch ? input[String(i)] : input; return respond(procedure, wrapped && Object.hasOwn(wrapped, "json") ? superjson.deserialize(wrapped) : wrapped, request.headers()); });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(batch ? responses : responses[0]) });
  }
  if (url.pathname.startsWith("/api/")) { unexpected.push(url.pathname); return route.fulfill({ status: 500, body: "Unexpected synthetic API request" }); }
  return route.continue();
});
const page = await context.newPage();
page.setDefaultTimeout(15000);
async function check(name, task) { const started = performance.now(); await task(); checks.push({ name, status: "passed", elapsedMs: Math.round(performance.now() - started) }); process.stdout.write(`PASS ${name}\n`); }
const count = procedure => calls.filter(call => call.procedure === procedure).length;
const memberRow = name => page.locator(".team-row").filter({ has: page.getByText(name, { exact: true }) });
async function noOverflow(label) {
  await page.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, undefined, { timeout: 3000 });
  const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  assert(dimensions.scroll <= dimensions.viewport + 1, `${label} overflows: ${JSON.stringify(dimensions)}`);
}
try {
  await check("Owner sees accurate active, pending, expired and removed states", async () => {
    await page.goto(new URL("/team", base).href);
    await page.getByRole("heading", { name: "Work in good company." }).waitFor();
    await memberRow("Active Member").getByText("Active", { exact: true }).waitFor();
    assert(await memberRow("Pending Member").getByText("Invited", { exact: true }).isVisible());
    assert(await memberRow("Expired Member").getByText("Expired", { exact: true }).isVisible());
    assert(await memberRow("Removed Member").getByText("Access removed", { exact: true }).isVisible());
    assert(await memberRow("Removed Member").getByRole("button", { name: "Invite again" }).isVisible());
    await noOverflow("Desktop Team page");
    await page.screenshot({ path: path.join(output, "team-desktop.png"), fullPage: true, animations: "disabled" });
  });
  await check("Owner invite validates required fields before any request", async () => {
    await page.getByRole("button", { name: "Invite member", exact: true }).click();
    await page.getByRole("button", { name: "Send invitation", exact: true }).click();
    await page.getByText("Enter a name (up to 255 characters).").waitFor();
    assert(await page.getByText("Enter a valid email address.").isVisible());
    assert.equal(count("team.invite"), 0);
    await page.getByRole("textbox", { name: "Full name" }).fill("New Admin");
    await page.getByRole("textbox", { name: "Email address" }).fill("invalid");
    await page.getByRole("button", { name: "Send invitation", exact: true }).click();
    assert.equal(count("team.invite"), 0);
  });
  await check("Role selection and failed delivery show an actionable private-link fallback", async () => {
    await page.getByRole("textbox", { name: "Email address" }).fill("new-admin@example.invalid");
    await page.getByRole("combobox", { name: "Workspace role", exact: true }).selectOption("admin");
    assert(await page.getByText("Workspace administrator", { exact: true }).isVisible());
    await page.getByRole("button", { name: "Send invitation", exact: true }).click();
    await page.getByText("Email delivery could not be confirmed", { exact: true }).waitFor();
    assert(await page.getByRole("button", { name: "Copy invitation link" }).isVisible());
    assert.deepEqual(calls.find(call => call.procedure === "team.invite").input, { name: "New Admin", email: "new-admin@example.invalid", role: "admin" });
    await memberRow("New Admin").getByText("Delivery failed", { exact: true }).waitFor();
    assert.equal(await page.getByRole("heading", { name: "Invite a team member" }).count(), 0);
  });
  await check("Owner can resend an expired invitation and sees provider acceptance", async () => {
    await memberRow("Expired Member").getByRole("button", { name: "Send again", exact: true }).click();
    await page.getByText("Invitation email accepted", { exact: true }).waitFor();
    await memberRow("Expired Member").getByText("Invited", { exact: true }).waitFor();
    assert.equal(calls.find(call => call.procedure === "team.resend").input.id, 13);
  });
  await check("Cancelling access removal has no mutation; confirmation removes access", async () => {
    await memberRow("Active Member").getByRole("button", { name: "Remove access" }).click();
    await page.getByRole("alertdialog").waitFor();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    assert.equal(count("team.revoke"), 0);
    await memberRow("Active Member").getByRole("button", { name: "Remove access" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove access" }).click();
    await memberRow("Active Member").getByText("Access removed", { exact: true }).waitFor();
    assert.equal(count("team.revoke"), 1);
    assert.equal(calls.find(call => call.procedure === "team.revoke").input.id, 11);
  });
  await check("Owner can change a member's role with an explicit labeled control", async () => {
    await page.getByRole("combobox", { name: "Role for Pending Member", exact: true }).selectOption("admin");
    await page.waitForFunction(() => document.querySelector('select[aria-label="Role for Pending Member"]')?.value === "admin");
    assert.deepEqual(calls.find(call => call.procedure === "team.updateRole").input, { id: 12, role: "admin" });
  });
  await check("Mobile Team and invitation form fit the viewport", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await noOverflow("Mobile Team page");
    await page.getByRole("button", { name: "Invite member", exact: true }).click();
    await page.getByRole("textbox", { name: "Full name" }).waitFor();
    await noOverflow("Mobile invite form");
    const fieldBounds = await page.getByRole("combobox", { name: "Workspace role", exact: true }).evaluate(select => { const control = select.getBoundingClientRect(); const card = select.closest(".fd-person-form").getBoundingClientRect(); return { left: control.left, right: control.right, cardLeft: card.left, cardRight: card.right }; });
    assert(fieldBounds.left >= fieldBounds.cardLeft + 12 && fieldBounds.right <= fieldBounds.cardRight - 12, "Role selector must fit inside the mobile form card, not merely the viewport");
    await page.screenshot({ path: path.join(output, "team-mobile.png"), fullPage: true, animations: "disabled" });
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.setViewportSize({ width: 1440, height: 1000 });
  });
  await check("Member sees the team without invitation, role, removal or billing controls", async () => {
    actorId = 802; selectedOwner = 801; role = "member";
    await page.reload();
    await page.getByRole("heading", { name: "Work in good company." }).waitFor();
    await memberRow("Pending Member").waitFor();
    assert.equal(await page.getByRole("button", { name: "Invite member", exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Remove access", exact: true }).count(), 0);
    assert.equal(await page.getByRole("combobox", { name: /^Role for / }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Billing", exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "FlowDocs Pay", exact: true }).count(), 0);
  });
  await check("Switching workspace selects the requested scope and reloads into it", async () => {
    await page.getByRole("combobox", { name: "Active workspace", exact: true }).selectOption("802");
    await page.waitForURL(new URL("/dashboard", base).href);
    await page.getByRole("combobox", { name: "Active workspace", exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('#workspace-switcher')?.value === "802");
    assert.deepEqual(calls.find(call => call.procedure === "team.selectWorkspace").input, { ownerId: 802 });
    assert(calls.some(call => call.scope === "802:802"), "New requests must carry the new per-tab workspace scope");
  });
  await check("Public invitation asks for verified sign-in before acceptance", async () => {
    authenticated = false;
    await page.goto(new URL(`/team/invite/${inviteToken}`, base).href);
    await page.getByRole("heading", { name: "Join a FlowDocs workspace" }).waitFor();
    await page.getByRole("button", { name: "Sign in with Google to continue" }).waitFor();
    assert((await page.locator("main").innerText()).includes("me…@example.invalid"));
    assert.equal(await page.getByRole("button", { name: "Accept invitation", exact: true }).count(), 0);
    assert.equal(count("team.accept"), 0);
  });
  await check("Wrong-account rejection remains visible and offers account switching", async () => {
    authenticated = true; actorId = 803; selectedOwner = 803;
    await page.reload();
    await page.getByRole("button", { name: "Accept invitation", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "verified Google account" }).waitFor();
    assert(await page.getByRole("button", { name: "Use a different Google account" }).isVisible());
    assert(page.url().includes("/team/invite/"));
  });
  await check("Expired invitation shows recovery without an acceptance action", async () => {
    inviteState = "expired";
    await page.reload();
    await page.getByRole("alert").filter({ hasText: "invalid, expired or already used" }).waitFor();
    assert(await page.getByRole("link", { name: "Open your workspace" }).isVisible());
    assert.equal(await page.getByRole("button", { name: "Accept invitation", exact: true }).count(), 0);
  });
  await check("Matching synthetic account accepts and opens the shared workspace", async () => {
    inviteState = "valid"; actorId = 802; selectedOwner = 802; role = "owner";
    await page.reload();
    await page.getByRole("button", { name: "Accept invitation", exact: true }).click();
    await page.waitForURL(new URL("/dashboard", base).href);
    await page.getByRole("combobox", { name: "Active workspace", exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('#workspace-switcher')?.value === "801");
    assert.equal(count("team.accept"), 2); // one deliberate wrong-account fixture, one accepted fixture
    assert.equal(role, "member");
  });
  assert.deepEqual(errors, [], "No browser exceptions are expected");
  assert.deepEqual(unexpected, [], "Unexpected API calls must not be silently ignored");
  assert(!calls.some(call => /documents\.send|signing\.complete|subscriptions\.checkout/.test(call.procedure)));
  await writeFile(path.join(output, "report.json"), JSON.stringify({ fixtureOnly: true, checks, browserErrors: errors, unexpectedApi: unexpected, apiCalls: calls.length, realEmailsSent: 0, realAccessChanges: 0 }, null, 2));
  process.stdout.write(`PASS ${checks.length} Team browser scenarios; no real email or access changes.\n`);
} catch (error) {
  await writeFile(path.join(output, "failure.json"), JSON.stringify({ message: String(error), checks, browserErrors: errors, unexpectedApi: unexpected, calls }, null, 2));
  await page.screenshot({ path: path.join(output, "failure.png"), fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
  if (vite) await vite.close();
}
