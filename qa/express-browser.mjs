/**
 * FlowDocs Express browser regression smoke test.
 *
 * Run against a LOCAL Vite/server instance:
 *   FLOWDOCS_TEST_BASE_URL=http://127.0.0.1:3000 node qa/express-browser.mjs
 * Or start Vite in the same process/network namespace:
 *   FLOWDOCS_TEST_START_VITE=1 FLOWDOCS_TEST_BASE_URL=http://127.0.0.1:3101 node qa/express-browser.mjs
 *
 * All API calls are synthetic fixtures. This verifies browser behavior, never
 * real model latency, persisted data, PDF rendering, billing or email delivery.
 * No production host is allowed. No signature request is sent.
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import superjson from "superjson";
import { PDFDocument } from "pdf-lib";
import { emptyConciergeSession } from "./fixtures/concierge-empty.mjs";

const localRequire = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = localRequire("playwright"));
} catch {
  const runtimeModules = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
  if (!runtimeModules) throw new Error("Install Playwright for this test or provide CODEX_PRIMARY_RUNTIME_NODE_MODULES.");
  ({ chromium } = createRequire(path.join(runtimeModules, "package.json"))("playwright"));
}
const base = new URL(process.env.FLOWDOCS_TEST_BASE_URL || "http://127.0.0.1:3000");
assert(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname), "This mock harness only runs against localhost.");
const outputDir = process.env.FLOWDOCS_TEST_OUTPUT || "/tmp/flowdocs-express-browser";
await mkdir(outputDir, { recursive: true });
const syntheticPdf = await PDFDocument.create();
syntheticPdf.addPage().drawText("Synthetic FlowDocs browser-test PDF. Not a customer document.");
const pdfBase64 = Buffer.from(await syntheticPdf.save()).toString("base64");

const calls = [];
const unexpectedApi = [];
const pageErrors = [];
const results = [];
let currentUser = 701;
let generationMode = "ai";
let nextDocumentId = 9301;
const storedDocs = new Map();

function fixtureUser() {
  return { id: currentUser, openId: `qa-user-${currentUser}`, name: `Test User ${currentUser}`, email: `user${currentUser}@example.invalid`, loginMethod: "test", role: "user", createdAt: new Date("2026-12-13T12:00:00Z"), updatedAt: new Date("2026-12-13T12:00:00Z"), lastSignedIn: new Date("2026-12-13T12:00:00Z") };
}
function result(data) { return { result: { data: superjson.serialize(data) } }; }
function failure(message, procedure) {
  return { error: superjson.serialize({ message, code: -32603, data: { code: "INTERNAL_SERVER_ERROR", httpStatus: 500, path: procedure } }) };
}
function documentDetail(id) {
  const saved = storedDocs.get(id);
  const signers = saved?.quickSigners || [];
  return {
    document: { id, ownerId: currentUser, title: saved?.title || "Test agreement", status: "draft", fileKey: `${currentUser}/documents/${id}/studio-test.pdf`, fileUrl: `/api/documents/${id}/pdf`, pageCount: 2, signingMode: "parallel", draftSigners: signers.map(s => ({ role: s.name })), createdAt: new Date(), updatedAt: new Date() },
    recipients: signers.map((signer, i) => ({ ...signer, id: id * 10 + i, documentId: id, signingOrder: i + 1, status: "pending" })),
    fields: signers.flatMap((_, i) => [{ id: id * 100 + i * 2, documentId: id, fieldType: "signature", label: "Signature", page: 2, x: 9, y: 23 + i * 17, width: 320, height: 46, isRequired: true, draftSignerOrder: i + 1, recipientId: null }, { id: id * 100 + i * 2 + 1, documentId: id, fieldType: "date", label: "Date signed", page: 2, x: 67, y: 23 + i * 17, width: 138, height: 46, isRequired: true, draftSignerOrder: i + 1, recipientId: null }]),
    events: [],
  };
}
function respond(procedure, input) {
  calls.push({ procedure, input, userId: currentUser });
  switch (procedure) {
    case "auth.me": return result({ ...fixtureUser(), workspaceScopeId: currentUser });
    case "team.current": return result({ ownerId: currentUser, role: "owner", ownerName: "QA Owner", canManageTeam: true, canManageSettings: true });
    case "team.workspaces": return result({ selectedOwnerId: currentUser, choices: [{ ownerId: currentUser, name: "Test workspace", role: "owner" }] });
    case "workspace.preferences": return result({ organizationName: "QA Studio", workspaceName: "Test workspace", senderName: "QA Studio", replyToEmail: "team@example.invalid", onboardingDismissed: true });
    case "brandKit.get": return result({ companyName: "QA Studio", monogram: "QA", color: "navy", style: "round", establishedYear: "", curvedText: false, border: "double", sealCenter: "monogram", showLogo: false, showSeal: false, logo: null });
    case "kai.available": return result({ configured: true, limit: 250, used: 0, tier: "business" });
    case "kaiConcierge.recent": return result([]);
    case "kaiConcierge.open": return result(emptyConciergeSession(currentUser, input));
    case "subscriptions.status": return result({ active: true, planId: "business", usage: { sent: 0, limit: 150 } });
    case "subscriptions.ownerTest": return result(false);
    case "subscriptions.trial": return result({ eligible: false, limit: 3, remaining: 0, recipients: 2 });
    case "notifications.list":
    case "documents.list":
    case "templates.list": return result([]);
    case "contacts.list": return result([{ id: 801, name: "Alex Example", email: "alex@example.invalid", company: "QA Studio" }]);
    case "studio.preview": return result({ base64: pdfBase64, pageCount: 1 });
    case "studio.save": {
      const id = input.id || nextDocumentId++;
      storedDocs.set(id, input);
      return result({ id, pageCount: input.quickSigners?.length ? 2 : 1, url: `/api/documents/${id}/pdf` });
    }
    case "documents.detail": return result(documentDetail(input.id));
    case "studio.detail": {
      const saved = storedDocs.get(input.id);
      return result({ title: saved?.title || "Test agreement", body: saved?.body || "", templateFill: null, editable: true, hasPdf: true, fieldCount: 0 });
    }
    case "express.generate": {
      if (generationMode === "error") return failure("Synthetic provider failure. Retry or choose a starter.", procedure);
      return result({ title: "Synthetic AI Letter", body: "## Welcome\nWelcome to QA Studio. Orientation is Monday at 10 AM.\n\nThis is a synthetic response used to verify the browser.\nLiteral text: <img src=x onerror=window.injected=true>", category: "letter", source: generationMode === "starter" ? "starter" : "ai", missingDetails: [], signerRoles: [], elapsedMs: 12, charged: generationMode === "ai", workflowId: input.workflowId, reused: false, notice: generationMode === "starter" ? "Starter draft: AI generation did not finish. Review and complete this editable starter. No AI credit used." : null });
    }
    default:
      unexpectedApi.push(procedure);
      return failure(`Unexpected API operation in test: ${procedure}`, procedure);
  }
}

let vite;
if (process.env.FLOWDOCS_TEST_START_VITE === "1") {
  const { createServer } = await import("vite");
  vite = await createServer({ server: { host: base.hostname, port: Number(base.port) || 3000, strictPort: true, open: false } });
  await vite.listen();
}
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
context.on("page", page => page.on("pageerror", error => pageErrors.push(error.message)));
await context.route("**/*", async route => {
  const request = route.request();
  const url = new URL(request.url());
  if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
  if (url.origin !== base.origin) return route.abort();
  if (url.pathname.startsWith("/api/trpc/")) {
    const procedures = decodeURIComponent(url.pathname.slice("/api/trpc/".length)).split(",");
    const raw = request.method() === "GET" ? url.searchParams.get("input") : request.postData();
    const input = raw ? JSON.parse(raw) : {};
    const batch = url.searchParams.get("batch") === "1";
    const response = procedures.map((procedure, i) => {
      const wrapped = batch ? input[String(i)] : input;
      const data = wrapped && Object.hasOwn(wrapped, "json") ? superjson.deserialize(wrapped) : wrapped;
      return respond(procedure, data);
    });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(batch ? response : response[0]) });
  }
  if (url.pathname.startsWith("/api/")) {
    if (/^\/api\/documents\/\d+\/pdf$/.test(url.pathname)) return route.fulfill({ status: 200, contentType: "application/pdf", body: Buffer.from(pdfBase64, "base64") });
    unexpectedApi.push(url.pathname);
    return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Unexpected API endpoint in mock test" }) });
  }
  return route.continue();
});
const page = await context.newPage();
page.setDefaultTimeout(15000);
async function check(name, task) {
  const started = performance.now();
  await task();
  results.push({ name, status: "passed", elapsedMs: Math.round(performance.now() - started) });
  process.stdout.write(`PASS ${name}\n`);
}
async function waitForSession(userId, includedText) {
  await page.waitForFunction(({ userId, includedText }) => (sessionStorage.getItem(`flowdocs_express_${userId}`) || "").includes(includedText), { userId, includedText });
}
async function noOverflow(label) {
  // Responsive drawers may animate while the viewport is resized. Check the
  // settled layout rather than a single animation frame during that transition.
  await page.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, undefined, { timeout: 2500 }).catch(() => {});
  const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  assert(dimensions.scroll <= dimensions.viewport + 1, `${label} overflows horizontally: ${JSON.stringify(dimensions)}`);
}
try {
  await check("Authenticated /create loads with an empty, usable composer", async () => {
    await page.goto(new URL("/create", base).href);
    await page.getByRole("heading", { name: "From a thought to a document." }).waitFor();
    assert(await page.getByRole("button", { name: "Create draft", exact: true }).isDisabled());
    assert.equal(calls.filter(c => c.procedure === "studio.save" || c.procedure === "express.generate").length, 0);
    await noOverflow("Desktop composer");
  });
  let starterBrowserMs;
  await check("Instant starter opens without an AI request", async () => {
    await page.getByRole("button", { name: "Use an instant starter" }).click();
    const started = performance.now();
    await page.getByRole("region", { name: "Instant starters" }).getByRole("button", { name: /^Agreement / }).click();
    await page.getByRole("textbox", { name: "Document text", exact: true }).waitFor();
    starterBrowserMs = Math.round(performance.now() - started);
    assert(starterBrowserMs < 30000, "Local starter did not open within 30 seconds");
    assert.equal(calls.filter(c => c.procedure === "express.generate").length, 0);
    assert((await page.getByRole("textbox", { name: "Document text", exact: true }).inputValue()).includes("QA Studio"));
  });
  await check("Missing details replace every matching placeholder and update preview", async () => {
    const inputs = page.locator(".fd-express-missing input");
    const count = await inputs.count();
    assert(count > 0, "Starter should contain reviewable missing details");
    for (let i = 0; i < count; i++) await inputs.nth(i).fill(`Confirmed detail ${i + 1}`);
    await page.getByRole("button", { name: "Apply details" }).click();
    assert.equal(await page.locator(".fd-express-missing").count(), 0);
    const body = await page.getByRole("textbox", { name: "Document text", exact: true }).inputValue();
    assert(!/\[[^\]\n]+\]/.test(body));
    assert((await page.getByRole("article", { name: "Document preview" }).innerText()).includes("Confirmed detail 1"));
    await page.getByRole("textbox", { name: "Document title", exact: true }).fill("QA Express Agreement");
  });
  await check("Save preserves title/body and shows persisted success", async () => {
    const body = await page.getByRole("textbox", { name: "Document text", exact: true }).inputValue();
    await page.getByRole("button", { name: "Save document", exact: true }).click();
    await page.getByRole("button", { name: "Saved", exact: true }).waitFor();
    const saved = calls.filter(c => c.procedure === "studio.save").at(-1);
    assert.equal(saved.input.title, "QA Express Agreement");
    assert.equal(saved.input.body, body);
    assert.equal(saved.input.quickSigners, undefined);
  });
  await check("PDF download uses the preview endpoint and expected filename", async () => {
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PDF", exact: true }).click();
    const download = await downloadEvent;
    assert.equal(download.suggestedFilename(), "QA Express Agreement.pdf");
    assert.equal(calls.filter(c => c.procedure === "studio.preview").length, 1);
  });
  await check("Unsaved edits survive reload in the same tab", async () => {
    const text = page.getByRole("textbox", { name: "Document text", exact: true });
    await text.fill((await text.inputValue()) + "\nUnique unsaved QA note 7001.");
    await waitForSession(701, "Unique unsaved QA note 7001.");
    await page.reload();
    await page.getByRole("textbox", { name: "Document text", exact: true }).waitFor();
    assert((await page.getByRole("textbox", { name: "Document text", exact: true }).inputValue()).includes("Unique unsaved QA note 7001."));
    assert(await page.getByRole("button", { name: "Save document", exact: true }).isEnabled());
  });
  await check("Switching fixture user cannot reveal another user's draft", async () => {
    currentUser = 702;
    await page.reload();
    await page.getByRole("heading", { name: "From a thought to a document." }).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Document text", exact: true }).count(), 0);
    assert.equal(await page.getByRole("textbox", { name: "What do you need to create?", exact: true }).inputValue(), "");
    assert(!(await page.locator("body").innerText()).includes("Unique unsaved QA note 7001."));
    currentUser = 701;
    await page.reload();
    await page.getByRole("textbox", { name: "Document text", exact: true }).waitFor();
    assert((await page.getByRole("textbox", { name: "Document text", exact: true }).inputValue()).includes("Unique unsaved QA note 7001."));
  });
  await check("Replacement guard preserves unsaved work when cancelled", async () => {
    await page.getByRole("button", { name: "Blank document", exact: true }).click();
    await page.getByRole("alertdialog").waitFor();
    await page.getByRole("button", { name: "Keep editing", exact: true }).click();
    assert((await page.getByRole("textbox", { name: "Document text", exact: true }).inputValue()).includes("Unique unsaved QA note 7001."));
  });
  await check("Desktop and mobile editor stay inside the viewport", async () => {
    await noOverflow("Desktop editor");
    await page.screenshot({ path: path.join(outputDir, "express-desktop.png"), fullPage: true, animations: "disabled" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.querySelector(".app-sidebar")?.getBoundingClientRect().right <= 1);
    await noOverflow("Mobile editor");
    await page.screenshot({ path: path.join(outputDir, "express-mobile.png"), fullPage: true, animations: "disabled" });
    await page.getByRole("button", { name: "Open navigation", exact: true }).click();
    await page.waitForFunction(() => document.querySelector(".app-sidebar")?.getBoundingClientRect().left >= -1);
    assert.equal(await page.getByRole("button", { name: "Open navigation", exact: true }).getAttribute("aria-expanded"), "true");
    await page.locator(".mobile-menu-close").click();
    await page.waitForFunction(() => document.querySelector(".app-sidebar")?.getBoundingClientRect().right <= 1);
    await page.setViewportSize({ width: 1440, height: 1000 });
  });
  await check("Signer validation blocks duplicates before automatic field preparation", async () => {
    await page.getByRole("button", { name: "Need signatures?" }).click();
    await page.getByRole("combobox", { name: "Choose contact for signer 1" }).selectOption("801");
    await page.getByRole("textbox", { name: "Signer 2 full name", exact: true }).fill("Jordan Example");
    await page.getByRole("textbox", { name: "Signer 2 email", exact: true }).fill("alex@example.invalid");
    const before = calls.filter(c => c.procedure === "studio.save").length;
    await page.getByRole("button", { name: "Prepare & review", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "different, valid email" }).waitFor();
    assert.equal(calls.filter(c => c.procedure === "studio.save").length, before);
  });
  await check("Prepared signing copy opens the review gate without sending", async () => {
    await page.getByRole("textbox", { name: "Signer 2 email", exact: true }).fill("jordan@example.invalid");
    await page.getByRole("button", { name: "Prepare & review", exact: true }).click();
    await page.waitForURL(/\/send\/\d+\?kai=1$/);
    const saved = calls.filter(c => c.procedure === "studio.save").at(-1).input;
    assert.equal(saved.prepare, true);
    assert.equal(saved.id, undefined, "Preparing must create a separate signing copy");
    assert.deepEqual(saved.quickSigners, [{ name: "Alex Example", email: "alex@example.invalid" }, { name: "Jordan Example", email: "jordan@example.invalid" }]);
    await page.getByRole("link", { name: "Review prepared PDF" }).waitFor();
    assert(await page.getByRole("button", { name: "Send request", exact: true }).isDisabled());
    assert.equal(calls.filter(c => c.procedure === "documents.send").length, 0);
  });
  await check("AI output appears as escaped editable text (synthetic response)", async () => {
    currentUser = 703;
    generationMode = "ai";
    await page.goto(new URL("/create", base).href);
    await page.getByRole("heading", { name: "From a thought to a document." }).waitFor();
    // Reload so the new synthetic user replaces the query cache, as sign-out does.
    await page.reload();
    await page.getByRole("textbox", { name: "What do you need to create?", exact: true }).fill("Write a welcome letter to QA Studio members. Orientation is Monday at 10 AM.");
    await page.getByRole("button", { name: "Create draft", exact: true }).click();
    await page.getByRole("textbox", { name: "Document text", exact: true }).waitFor();
    assert((await page.getByRole("article", { name: "Document preview" }).innerText()).includes("<img src=x"));
    assert.equal(await page.locator(".fd-express-paper img").count(), 0);
    assert.equal(await page.evaluate(() => window.injected), undefined);
    assert((await page.locator(".fd-express-ready").innerText()).includes("AI draft"));
  });
  await check("Provider failure preserves the prompt and supports an explicit starter recovery", async () => {
    currentUser = 704;
    generationMode = "error";
    await page.reload();
    const prompt = "Write a welcome letter with the supplied opening times and contact details.";
    await page.getByRole("textbox", { name: "What do you need to create?", exact: true }).fill(prompt);
    await page.getByRole("button", { name: "Create draft", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "Synthetic provider failure" }).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "What do you need to create?", exact: true }).inputValue(), prompt);
    assert.equal(await page.getByRole("textbox", { name: "Document text", exact: true }).count(), 0);
    generationMode = "starter";
    await page.getByRole("button", { name: "Create draft", exact: true }).click();
    await page.getByRole("textbox", { name: "Document text", exact: true }).waitFor();
    assert((await page.locator(".fd-express-ready").innerText()).includes("Starter draft"));
    assert((await page.locator(".fd-express-notice").innerText()).includes("No AI credit used"));
  });
  assert.deepEqual(unexpectedApi, [], "Test made unhandled API operations");
  assert.deepEqual(pageErrors, [], "Browser reported runtime exceptions");
  const report = { kind: "local-browser-regression", apiMode: "all synthetic; no live account/model/database/email calls", base: base.href, results, localStarterBrowserMs: starterBrowserMs, productionLatencyVerified: false, unexpectedApi, pageErrors, signatureRequestsSent: calls.filter(c => c.procedure === "documents.send").length, screenshots: ["express-desktop.png", "express-mobile.png"] };
  await writeFile(path.join(outputDir, "report.json"), JSON.stringify(report, null, 2));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  await page.screenshot({ path: path.join(outputDir, "failure.png"), fullPage: true }).catch(() => {});
  await writeFile(path.join(outputDir, "failure.json"), JSON.stringify({ error: String(error), results, unexpectedApi, pageErrors, recentCalls: calls.slice(-12) }, null, 2));
  throw error;
} finally {
  await context.close();
  await browser.close();
  await vite?.close();
}
