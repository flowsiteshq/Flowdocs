import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { documents, documentFields, documentRecipients, documentEvents, notifications } from "../drizzle/schema";

const mock = vi.hoisted(() => ({ db: { select: vi.fn(), update: vi.fn(), delete: vi.fn(), insert: vi.fn(), transaction: vi.fn() } }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: () => mock.db }));
import { addRecipients } from "./db";

const dialect = new MySqlDialect();
let status: string;
let owner: number;
let recipients: Array<Record<string, unknown>>;
let inTransaction: boolean;
let changes: Array<{ table: unknown; transaction: boolean }>;
const originalRecipient = { id: 22, documentId: 5, name: "Original", email: "original@example.test", signingOrder: 1, signingToken: "original-token" };
const replacement = [{ name: "New Signer", email: "new@example.test", signingOrder: 1 }];

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("DATABASE_URL", "mysql://synthetic:synthetic@localhost/synthetic");
  status = "draft"; owner = 12; inTransaction = false; changes = [];
  recipients = [{ ...originalRecipient }];
  mock.db.select.mockImplementation(() => ({ from: (table: unknown) => {
    let condition: unknown;
    const read = () => {
      if (table === documentRecipients) return recipients;
      if (table !== documents) return [];
      const params = dialect.sqlToQuery(condition as Parameters<typeof dialect.sqlToQuery>[0]).params;
      return params.includes(owner) ? [{ id: 5, ownerId: owner, status }] : [];
    };
    const query = { where: (value: unknown) => { condition = value; return query; }, for: async () => read(), orderBy: async () => read(), limit: async () => read() };
    return query;
  } }));
  mock.db.delete.mockImplementation((table: unknown) => ({ where: async () => {
    changes.push({ table, transaction: inTransaction });
    if (table === documentRecipients) recipients = [];
  } }));
  mock.db.insert.mockImplementation((table: unknown) => ({ values: async (value: unknown) => {
    changes.push({ table, transaction: inTransaction });
    if (table === documentRecipients) recipients = (value as Array<Record<string, unknown>>).map((row, index) => ({ id: 30 + index, ...row }));
    return [{ insertId: 1 }];
  } }));
  mock.db.update.mockImplementation((table: unknown) => ({ set: () => ({ where: async () => { changes.push({ table, transaction: inTransaction }); } }) }));
  mock.db.transaction.mockImplementation(async (fn: (tx: typeof mock.db) => unknown) => {
    inTransaction = true;
    try { return await fn(mock.db); } finally { inTransaction = false; }
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("draft recipient edits", () => {
  it("replaces recipients and their field references within one locked transaction", async () => {
    const result = await addRecipients(12, 5, replacement);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ name: "New Signer", email: "new@example.test", signingToken: expect.stringMatching(/^[a-f0-9]{32}$/) });
    expect(changes.filter(change => change.table !== notifications).every(change => change.transaction)).toBe(true);
    expect(changes.map(change => change.table)).toEqual(expect.arrayContaining([documentRecipients, documentFields, documentEvents]));
  });

  it("preserves active signing links when sending wins the lock", async () => {
    mock.db.transaction.mockImplementation(async (fn: (tx: typeof mock.db) => unknown) => { status = "pending"; return fn(mock.db); });
    await expect(addRecipients(12, 5, replacement)).rejects.toThrow("Only draft documents");
    expect(recipients).toEqual([originalRecipient]);
    expect(changes).toEqual([]);
  });

  it("cannot replace recipients in another workspace", async () => {
    expect(await addRecipients(99, 5, replacement)).toEqual([]);
    expect(recipients).toEqual([originalRecipient]);
    expect(changes).toEqual([]);
  });

  it("rejects duplicate recipient addresses without touching a draft", async () => {
    await expect(addRecipients(12, 5, [...replacement, { ...replacement[0], signingOrder: 2 }])).rejects.toThrow("unique email");
    expect(mock.db.transaction).not.toHaveBeenCalled();
    expect(recipients).toEqual([originalRecipient]);
  });
});
