import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { documents, documentEvents, notifications, type User } from "../drizzle/schema";

const mocks = vi.hoisted(() => ({ db: { select: vi.fn(), insert: vi.fn(), update: vi.fn() }, workspaceAccess: vi.fn() }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: () => mocks.db }));
vi.mock("./teamAccess", async importOriginal => ({ ...await importOriginal<typeof import("./teamAccess")>(), workspaceAccessForRequest: mocks.workspaceAccess }));
import { appRouter } from "./routers";
import { createDocument } from "./db";
import { formatWorkspaceActor, runWithWorkspaceActor, workspaceActorName } from "./workspaceActor";

const owner = { id: 100, name: "Workspace Owner", email: "owner@example.test", role: "admin", loginMethod: "google", openId: "google:owner" } as User;
const alice = { id: 21, name: "Alice Member", email: "alice@example.test", role: "user", loginMethod: "google", openId: "google:alice" } as User;
const bob = { id: 22, name: "Bob Member", email: "bob@example.test", role: "user", loginMethod: "google", openId: "google:bob" } as User;
const dialect = new MySqlDialect();
const ctx = (user: User) => ({ user, req: { headers: {} }, res: {} } as any);
let records: Array<Record<string, any>>, events: Array<Record<string, any>>;
let waitForBoth: boolean, arrivals: number, release: () => void, barrier: Promise<void>;

beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("DATABASE_URL", "mysql://synthetic:synthetic@localhost/synthetic");
  records = []; events = []; arrivals = 0; waitForBoth = false;
  barrier = new Promise<void>(resolve => { release = resolve; });
  mocks.workspaceAccess.mockImplementation(async (actor: User) => ({ ownerId: owner.id, owner, actor, role: "member" }));
  mocks.db.insert.mockImplementation((table: unknown) => ({ values: async (values: Record<string, any>) => {
    if (table === documents) {
      const row = { id: records.length + 1, ...values }; records.push(row);
      if (waitForBoth) { if (++arrivals === 2) release(); await barrier; }
      return [{ insertId: row.id }];
    }
    if (table === documentEvents) events.push({ ...values });
    if (table === notifications) return [{ insertId: 1 }];
    return [{ insertId: 1 }];
  } }));
  mocks.db.select.mockImplementation(() => ({ from: (table: unknown) => {
    let condition: any;
    const read = () => {
      if (table !== documents) return [];
      const query = dialect.sqlToQuery(condition);
      let parameter = 0;
      const comparisons = [...query.sql.matchAll(/`[^`]+`\.`([^`]+)` = \?/g)];
      return records.filter(row => { parameter = 0; return comparisons.every(comparison => row[comparison[1]] === query.params[parameter++]); });
    };
    const query = { where: (value: unknown) => { condition = value; return query; }, limit: async () => read(), orderBy: async () => read(), then: (resolve: any, reject: any) => Promise.resolve(read()).then(resolve, reject) };
    return query;
  } }));
  mocks.db.update.mockImplementation(() => ({ set: (values: Record<string, any>) => ({ where: async () => { Object.assign(records[0], values); return [{ affectedRows: 1 }]; } }) }));
});
afterEach(() => vi.unstubAllEnvs());

describe("authenticated workspace audit actor", () => {
  it("attributes interleaved actual document creations to their real members, not the owner", async () => {
    waitForBoth = true;
    const [first, second] = await Promise.all([
      appRouter.createCaller(ctx(alice)).documents.create({ title: "Alice document" }),
      appRouter.createCaller(ctx(bob)).documents.create({ title: "Bob document" }),
    ]);
    expect(first).toMatchObject({ ownerId: owner.id, title: "Alice document" });
    expect(second).toMatchObject({ ownerId: owner.id, title: "Bob document" });
    const firstEvent = events.find(event => event.documentId === first?.id);
    const secondEvent = events.find(event => event.documentId === second?.id);
    expect(firstEvent).toMatchObject({ eventType: "created", actorName: "Alice Member <alice@example.test> [account 21]" });
    expect(secondEvent).toMatchObject({ eventType: "created", actorName: "Bob Member <bob@example.test> [account 22]" });
    expect(firstEvent?.actorName).not.toContain("Workspace Owner");
    expect(workspaceActorName(owner.id)).toBe("Workspace user");
  });

  it("uses the real actor for an actual void event", async () => {
    records.push({ id: 7, ownerId: owner.id, title: "Draft", status: "draft", sentAt: null, completedAt: null });
    await appRouter.createCaller(ctx(bob)).documents.void({ id: 7 });
    expect(events).toContainEqual(expect.objectContaining({ documentId: 7, eventType: "voided", actorName: "Bob Member <bob@example.test> [account 22]" }));
  });

  it("restores nested scopes and refuses attribution to a different workspace", async () => {
    await runWithWorkspaceActor(alice, 100, async () => {
      await Promise.resolve();
      expect(workspaceActorName(100)).toBe(formatWorkspaceActor(alice));
      expect(workspaceActorName(999)).toBe("Workspace user");
      await runWithWorkspaceActor(bob, 200, async () => {
        await Promise.resolve();
        expect(workspaceActorName(200)).toBe(formatWorkspaceActor(bob));
        expect(workspaceActorName(100)).toBe("Workspace user");
      });
      expect(workspaceActorName(100)).toBe(formatWorkspaceActor(alice));
    });
    expect(workspaceActorName(100)).toBe("Workspace user");
  });

  it("does not leak actor identity after an error or into a no-context service call", async () => {
    await expect(runWithWorkspaceActor(alice, 100, async () => { await Promise.resolve(); throw new Error("Synthetic failure"); })).rejects.toThrow("Synthetic failure");
    expect(workspaceActorName(100)).toBe("Workspace user");
    await createDocument({ ownerId: 100, title: "Background-created draft", status: "draft" });
    expect(events[0].actorName).toBe("Workspace user");
  });

  it("retains a stable account ID within the stored name length and removes control characters", () => {
    const label = formatWorkspaceActor({ id: Number.MAX_SAFE_INTEGER, name: "Long\nName " + "界".repeat(400), email: "verylong".repeat(50) + "@example.test" });
    expect(Array.from(label).length).toBeLessThanOrEqual(255);
    expect(label).toMatch(/\[account 9007199254740991\]$/);
    expect(label).not.toMatch(/[\u0000-\u001f\u007f]/);
    expect(formatWorkspaceActor({ id: 5, name: null, email: null })).toBe("Workspace user [account 5]");
  });
});
