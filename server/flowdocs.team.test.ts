import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { teamMembers, users, workspacePreferences, type User } from "../drizzle/schema";

const mocks = vi.hoisted(() => ({ db: { select: vi.fn(), update: vi.fn(), insert: vi.fn(), transaction: vi.fn() }, send: vi.fn(), configured: vi.fn(), authenticate: vi.fn(), documents: vi.fn(), detail: vi.fn(), storageRead: vi.fn(), storageConfigured: vi.fn(), canAccess: vi.fn() }));
vi.mock("./db", async importOriginal => ({ ...await importOriginal<typeof import("./db")>(), getDb: async () => mocks.db, listDocumentsForOwner: mocks.documents, getDocumentDetail: mocks.detail, canAccessStoredFile: mocks.canAccess }));
vi.mock("./completionEmails", async importOriginal => ({ ...await importOriginal<typeof import("./completionEmails")>(), sendTransactionalEmail: mocks.send, transactionalEmailConfigured: mocks.configured }));
vi.mock("./_core/sdk", () => ({ sdk: { authenticateRequest: mocks.authenticate } }));
vi.mock("./storage", async importOriginal => ({ ...await importOriginal<typeof import("./storage")>(), storageRead: mocks.storageRead, storageConfigured: mocks.storageConfigured }));
import { appRouter } from "./routers";
import { acceptTeamInvitation, createTeamInvitation, TEAM_INVITATION_MS, teamInvitationCopy } from "./team";
import { requestedWorkspaceOwner, resolveWorkspaceAccess, WORKSPACE_COOKIE, workspaceAccessForRequest } from "./teamAccess";
import { registerStorageProxy } from "./_core/storageProxy";

const dialect = new MySqlDialect();
const owner = { id: 1, openId: "google:owner", name: "Owner", email: "owner@example.test", loginMethod: "google", role: "admin" } as User;
const actor = { id: 2, openId: "google:member", name: "Member", email: "member@example.test", loginMethod: "google", role: "user" } as User;
let rows: Array<Record<string, any>>;
let changes: Array<{ table: unknown; values: unknown }>;
let locked: Array<unknown>;
let transaction = false;
let beforeTransaction: (() => void) | undefined;
let server: Server | undefined;
const token = "a".repeat(64);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const context = (user = actor, ownerId = 1) => ({ user, req: { headers: { cookie: `${WORKSPACE_COOKIE}=${user.id}:${ownerId}` }, protocol: "https" }, res: { cookie: vi.fn(), clearCookie: vi.fn() } } as any);

function match(row: Record<string, any>, condition: any) {
  if (!condition) return true;
  const query = dialect.sqlToQuery(condition);
  let parameter = 0;
  const comparisons = [...query.sql.matchAll(/`[^`]+`\.`([^`]+)` (?:= \?|is null)/g)];
  return comparisons.every(comparison => comparison[0].endsWith("is null") ? row[comparison[1]] == null : row[comparison[1]] === query.params[parameter++]);
}

beforeEach(() => {
  vi.resetAllMocks();
  rows = []; changes = []; locked = []; transaction = false; beforeTransaction = undefined;
  mocks.configured.mockReturnValue(true); mocks.send.mockResolvedValue({ ok: true, retryable: false });
  mocks.documents.mockResolvedValue([{ id: 10, ownerId: 1, title: "Shared document" }]);
  mocks.storageConfigured.mockReturnValue(true); mocks.storageRead.mockResolvedValue(Buffer.from("%PDF-1.7 shared"));
  mocks.detail.mockResolvedValue({ document: { id: 10, ownerId: 1, title: "Shared document", fileKey: "1/documents/10/original.pdf", status: "draft" } });
  mocks.authenticate.mockResolvedValue(actor); mocks.canAccess.mockResolvedValue(false);
  vi.stubEnv("FLOWDOCS_PUBLIC_URL", "https://flowdocs.example.test");
  mocks.db.select.mockImplementation(() => ({ from: (table: unknown) => {
    let condition: any; let limit: number | undefined;
    const read = () => {
      const source = table === users ? [owner, actor] : table === teamMembers ? rows : table === workspacePreferences ? [{ userId: 1, workspaceName: "Shared workspace" }, { userId: 2, workspaceName: "Personal workspace" }] : [];
      return source.filter(row => match(row, condition)).slice(0, limit);
    };
    const query = { where: (value: unknown) => { condition = value; return query; }, orderBy: () => query, limit: (value: number) => { limit = value; return query; }, for: async () => { expect(transaction).toBe(true); locked.push(table); return read(); }, then: (resolve: any, reject: any) => Promise.resolve(read()).then(resolve, reject) };
    return query;
  } }));
  mocks.db.insert.mockImplementation((table: unknown) => ({ values: async (values: Record<string, any>) => {
    changes.push({ table, values });
    if (table === teamMembers) rows.push({ id: rows.length + 10, createdAt: new Date(), ...values });
    return [{ insertId: rows.at(-1)?.id ?? 10 }];
  } }));
  mocks.db.update.mockImplementation((table: unknown) => ({ set: (values: Record<string, any>) => ({ where: async (condition: any) => {
    changes.push({ table, values });
    if (table === teamMembers) rows.filter(row => match(row, condition)).forEach(row => Object.assign(row, values));
    return [{ affectedRows: 1 }];
  } }) }));
  mocks.db.transaction.mockImplementation(async (operation: (db: typeof mocks.db) => Promise<unknown>) => {
    beforeTransaction?.(); beforeTransaction = undefined;
    const previous = structuredClone(rows);
    transaction = true;
    try { return await operation(mocks.db); } catch (error) { rows = previous; throw error; } finally { transaction = false; }
  });
});
afterEach(async () => { vi.unstubAllEnvs(); if (server) await new Promise<void>(resolve => server!.close(() => resolve())); server = undefined; });
function pending(overrides: Record<string, unknown> = {}) {
  const row = { id: 10, ownerId: 1, userId: null, name: "Member", email: actor.email, role: "member", inviteStatus: "invited", inviteTokenHash: hash(token), inviteExpiresAt: new Date(Date.now() + TEAM_INVITATION_MS), invitedAt: new Date(Date.now() - 60_000), acceptedAt: null, revokedAt: null, deliveryStatus: "sent", createdAt: new Date(), ...overrides };
  rows.push(row); return row;
}
function active(overrides: Record<string, unknown> = {}) { return pending({ userId: actor.id, inviteStatus: "active", inviteTokenHash: null, acceptedAt: new Date(), ...overrides }); }

describe("team invitation lifecycle", () => {
  it("sends a private invitation and stores only an expiring token hash", async () => {
    const result = await createTeamInvitation(owner, { name: "Member", email: "MEMBER@example.test", role: "member" });
    const raw = result.inviteUrl.split("/").at(-1)!;
    expect(raw).toMatch(/^[a-f0-9]{64}$/);
    expect(rows[0].inviteTokenHash).toBe(hash(raw));
    expect(rows[0].inviteTokenHash).not.toBe(raw);
    expect(rows[0].userId).toBeNull(); expect(rows[0].inviteStatus).toBe("invited");
    expect(rows[0].inviteExpiresAt.getTime() - rows[0].invitedAt.getTime()).toBe(TEAM_INVITATION_MS);
    expect(result.deliveryStatus).toBe("sent");
    expect(mocks.send).toHaveBeenCalledWith(actor.email, expect.any(String), expect.stringContaining(result.inviteUrl), expect.stringMatching(/^flowdocs-team-10-/), expect.stringContaining("verified Google account"));
    expect(locked).toContain(users);
  });
  it("does not call an unsent invitation delivered and preserves a shareable private link", async () => {
    mocks.send.mockResolvedValue({ ok: false, retryable: true });
    expect((await createTeamInvitation(owner, { name: "Member", email: actor.email!, role: "member" })).deliveryStatus).toBe("failed");
    expect(rows[0].deliveryStatus).toBe("failed");
    rows = []; mocks.configured.mockReturnValue(false); mocks.send.mockClear();
    expect((await createTeamInvitation(owner, { name: "Member", email: actor.email!, role: "member" })).deliveryStatus).toBe("manual");
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("rotates the invitation on resend so the old link cannot activate access", async () => {
    const prior = pending();
    const result = await createTeamInvitation(owner, { name: prior.name, email: prior.email!, role: "member" }, prior.id);
    expect(rows).toHaveLength(1); expect(rows[0].inviteTokenHash).not.toBe(hash(token));
    await expect(acceptTeamInvitation(actor, token)).rejects.toThrow("invalid, expired or already used");
    await expect(acceptTeamInvitation(actor, result.inviteUrl.split("/").at(-1)!)).resolves.toMatchObject({ ownerId: 1 });
  });
  it("accepts once with the exact verified Google identity and never elevates the platform account", async () => {
    pending();
    await expect(acceptTeamInvitation(actor, token)).resolves.toMatchObject({ ownerId: 1 });
    expect(rows[0]).toMatchObject({ userId: actor.id, inviteStatus: "active", inviteTokenHash: null });
    expect(rows[0].acceptedAt).toBeInstanceOf(Date);
    expect(changes.every(change => change.table === teamMembers)).toBe(true);
    await expect(acceptTeamInvitation(actor, token)).rejects.toThrow("invalid, expired or already used");
  });
  it.each([
    ["wrong verified email", { ...actor, email: "wrong@example.test" }, {}],
    ["unverified password account", { ...actor, loginMethod: "password", openId: "owner" }, {}],
    ["Google label without verified identity", { ...actor, openId: "owner" }, {}],
    ["expired invitation", actor, { inviteExpiresAt: new Date(0) }],
    ["revoked invitation", actor, { revokedAt: new Date() }],
  ])("denies %s", async (_name, account, overrides) => {
    pending(overrides as Record<string, unknown>);
    await expect(acceptTeamInvitation(account as User, token)).rejects.toThrow();
    expect(changes).toEqual([]);
  });
  it("rechecks the token after acquiring the owner and invitation row locks", async () => {
    pending(); beforeTransaction = () => { rows[0].revokedAt = new Date(); rows[0].inviteTokenHash = null; };
    await expect(acceptTeamInvitation(actor, token)).rejects.toThrow("invalid, expired or already used");
    expect(changes).toEqual([]); expect(locked).toEqual([users, teamMembers]);
  });
  it("escapes display text in invitation HTML", () => {
    const copy = teamInvitationCopy({ name: "<script>alert(1)</script>", ownerName: "Owner & Co", workspaceName: "<Workspace>", role: "admin", url: "https://flowdocs.example.test/team/invite/abc" });
    expect(copy.html).not.toContain("<script>"); expect(copy.html).toContain("&lt;Workspace&gt;");
    expect(copy.text).toContain("Billing, payment-account setup and team access remain controlled by the owner");
  });
});

describe("shared workspace authorization", () => {
  it("keeps identity and owner separate while routing shared document queries", async () => {
    active();
    expect(await resolveWorkspaceAccess(actor, 1)).toMatchObject({ actor: { id: 2, role: "user" }, owner: { id: 1, role: "admin" }, role: "member" });
    const caller = appRouter.createCaller(context());
    expect((await caller.auth.me())?.id).toBe(actor.id);
    await expect(caller.documents.list()).resolves.toHaveLength(1);
    expect(mocks.documents).toHaveBeenCalledWith(owner.id);
    await expect(caller.admin.customers({ search: "", page: 0 })).rejects.toThrow();
  });
  it("rechecks accepted membership on every request and denies access immediately after revocation", async () => {
    const row = active();
    await appRouter.createCaller(context()).documents.list();
    row.revokedAt = new Date();
    await expect(appRouter.createCaller(context()).documents.list()).rejects.toThrow("no longer have access");
    expect(mocks.documents).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["pending", { userId: actor.id }],
    ["expired pending", { userId: actor.id, inviteExpiresAt: new Date(0) }],
    ["wrong account", { userId: 999, inviteStatus: "active", acceptedAt: new Date() }],
    ["legacy active row without acceptance", { userId: actor.id, inviteStatus: "active" }],
  ])("denies %s rows from document access", async (_name, overrides) => {
    pending(overrides);
    await expect(appRouter.createCaller(context()).documents.list()).rejects.toThrow("no longer have access");
    expect(mocks.documents).not.toHaveBeenCalled();
  });
  it.each(["member", "admin"])("does not grant %s team, billing or payment-account administration", async role => {
    active({ role }); const caller = appRouter.createCaller(context());
    await expect(caller.team.invite({ name: "Other", email: "other@example.test", role: "admin" })).rejects.toThrow("Only the workspace owner");
    await expect(caller.team.updateRole({ id: 10, role: "admin" })).rejects.toThrow("Only the workspace owner");
    await expect(caller.subscriptions.portal()).rejects.toThrow("Only the workspace owner");
    await expect(caller.pay.onboarding()).rejects.toThrow("Only the workspace owner");
    await expect(caller.documents.send({ id: 10, recipients: [{ name: "Signer", email: "signer@example.test", signingOrder: 1 }], fieldAssignments: [], subscriptionSessionId: "cs_example_test" })).rejects.toThrow("Only the workspace owner");
  });
  it("requires admin or owner for profile and branding writes", async () => {
    active(); const caller = appRouter.createCaller(context());
    await expect(caller.workspace.updateProfile({ workspaceName: "Changed", organizationName: "" })).rejects.toThrow("administrator");
    expect(changes).toEqual([]);
  });
  it("rejects an unapproved workspace selection and isolates a stale tab", async () => {
    expect(requestedWorkspaceOwner({ headers: { cookie: `${WORKSPACE_COOKIE}=999:1` } }, 2)).toBe(2);
    await expect(appRouter.createCaller(context(actor, 2)).team.selectWorkspace({ ownerId: 1 })).rejects.toThrow("no longer have access");
    active();
    await expect(workspaceAccessForRequest(actor, { headers: { cookie: `${WORKSPACE_COOKIE}=2:1`, "x-flowdocs-workspace": "2:2" } })).rejects.toThrow("changed in another tab");
  });
  it("lets only the owner revoke membership, invalidating both access and the token", async () => {
    active({ inviteTokenHash: hash(token) });
    await appRouter.createCaller(context(owner, 1)).team.revoke({ id: 10 });
    expect(rows[0].revokedAt).toBeInstanceOf(Date); expect(rows[0].inviteTokenHash).toBeNull();
    await expect(resolveWorkspaceAccess(actor, 1)).rejects.toThrow("no longer have access");
  });
  it("keeps invitation hashes and account binding out of the team list", async () => {
    pending();
    const result = await appRouter.createCaller(context(owner, 1)).team.list();
    expect(result[0]).toMatchObject({ name: "Member", inviteStatus: "invited" });
    expect(result[0]).not.toHaveProperty("inviteTokenHash"); expect(result[0]).not.toHaveProperty("userId");
  });
  it("only sets a workspace cookie after validating active membership", async () => {
    active(); const ctx = context(actor, 2);
    await expect(appRouter.createCaller(ctx).team.selectWorkspace({ ownerId: 1 })).resolves.toEqual({ ownerId: 1, actorId: 2 });
    expect(ctx.res.cookie).toHaveBeenCalledWith(WORKSPACE_COOKIE, "2:1", expect.objectContaining({ httpOnly: true, secure: true, sameSite: "lax", path: "/" }));
  });
  it("cannot revoke another owner's membership record", async () => {
    active({ ownerId: 999 });
    await expect(appRouter.createCaller(context(owner, 1)).team.revoke({ id: 10 })).rejects.toThrow("not found");
    expect(changes).toEqual([]);
  });
});

describe("shared workspace HTTP PDF authorization", () => {
  async function pdf() {
    if (!server) { const app = express(); registerStorageProxy(app); server = app.listen(0); await new Promise<void>(resolve => server!.once("listening", resolve)); }
    return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/documents/10/pdf?download=1`, { headers: { cookie: `${WORKSPACE_COOKIE}=2:1` } });
  }
  it("allows an accepted teammate to retrieve the workspace PDF, then denies after revoke", async () => {
    const row = active();
    expect((await pdf()).status).toBe(200); expect(mocks.detail).toHaveBeenCalledWith(1, 10);
    row.revokedAt = new Date(); mocks.storageRead.mockClear();
    expect((await pdf()).status).toBe(403); expect(mocks.storageRead).not.toHaveBeenCalled();
  });
  it.each([
    ["expired pending invite", { userId: actor.id, inviteExpiresAt: new Date(0) }],
    ["wrong accepted user", { userId: 999, inviteStatus: "active", acceptedAt: new Date() }],
    ["legacy active record", { userId: actor.id, inviteStatus: "active" }],
  ])("denies %s before reading a file", async (_label, overrides) => {
    pending(overrides); expect((await pdf()).status).toBe(403); expect(mocks.storageRead).not.toHaveBeenCalled();
  });
});

it("does not activate legacy invitation records in the migration", () => {
  const migration = readFileSync(new URL("../drizzle/0028_team_invitations.sql", import.meta.url), "utf8");
  expect(migration).not.toMatch(/UPDATE|DELETE|DROP TABLE/i);
  expect(migration).toContain("inviteTokenHash"); expect(migration).toContain("acceptedAt");
});
