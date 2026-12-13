import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { documents, documentFields, documentStudioDrafts, documentSealLayouts, documentEvents, documentRecipients, notifications, payRequests } from "../drizzle/schema";

const mock = vi.hoisted(() => ({ db: { select: vi.fn(), update: vi.fn(), delete: vi.fn(), insert: vi.fn(), transaction: vi.fn() } }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: () => mock.db }));
import { attachDocumentFile } from "./db";

const dialect = new MySqlDialect();
const oldSource = "12/documents/5/old.pdf";
let document: Record<string, unknown>;
let rows: Map<unknown, Record<string, unknown>[]>;
let changedDuringUpload: boolean;
let inTransaction: boolean;
let changes: Array<{ table: unknown; transaction: boolean }>;

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("DATABASE_URL", "mysql://synthetic:synthetic@localhost/synthetic");
  document = { id: 5, ownerId: 12, status: "draft", fileKey: oldSource, fileUrl: "/old.pdf" };
  rows = new Map([
    [documentFields, [{ id: 1, documentId: 5, page: 4, fieldType: "signature" }]],
    [documentStudioDrafts, [{ documentId: 5, ownerId: 12, body: "Old agreement" }]],
    [documentSealLayouts, [{ documentId: 5, ownerId: 12 }]],
    [documentRecipients, []], [documentEvents, []], [notifications, []],
  ]);
  changedDuringUpload = false;
  inTransaction = false;
  changes = [];
  mock.db.select.mockImplementation(() => ({ from: (table: unknown) => {
    let condition: unknown;
    const read = () => {
      if (table !== documents) return rows.get(table) ?? [];
      const params = dialect.sqlToQuery(condition as Parameters<typeof dialect.sqlToQuery>[0]).params;
      return params.includes(12) ? [document] : [];
    };
    const query = {
      where: (value: unknown) => { condition = value; return query; },
      limit: async () => read(), orderBy: async () => read(), for: async () => read(),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(read()).then(resolve),
    };
    return query;
  } }));
  mock.db.update.mockImplementation((table: unknown) => ({ set: (value: Record<string, unknown>) => ({ where: async () => {
    changes.push({ table, transaction: inTransaction });
    if (table === documents) Object.assign(document, value);
    return [{ affectedRows: 1 }];
  } }) }));
  mock.db.delete.mockImplementation((table: unknown) => ({ where: async () => {
    changes.push({ table, transaction: inTransaction });
    rows.set(table, []);
  } }));
  mock.db.insert.mockReturnValue({ values: async () => [{ insertId: 1 }] });
  mock.db.transaction.mockImplementation(async (fn: (tx: typeof mock.db) => unknown) => {
    if (changedDuringUpload) document.status = "pending";
    inTransaction = true;
    try { return await fn(mock.db); } finally { inTransaction = false; }
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("replacing a prepared PDF", () => {
  const replacement = { fileKey: "12/documents/5/upload-unique-agreement.pdf", fileUrl: "/new.pdf", pageCount: 1 };

  it("atomically clears obsolete signing coordinates and old Studio/artwork metadata", async () => {
    const result = await attachDocumentFile(12, 5, replacement);
    expect(result?.document.fileKey).toBe(replacement.fileKey);
    expect(result?.fields).toEqual([]);
    expect(rows.get(documentStudioDrafts)).toEqual([]);
    expect(rows.get(documentSealLayouts)).toEqual([]);
    expect(changes.map(change => change.table)).toEqual(expect.arrayContaining([documents, documentFields, documentStudioDrafts, documentSealLayouts, payRequests]));
    expect(changes.every(change => change.transaction)).toBe(true);
  });

  it("preserves fields and source if a send wins the transaction race", async () => {
    changedDuringUpload = true;
    await expect(attachDocumentFile(12, 5, replacement)).rejects.toThrow("Only draft documents");
    expect(document.fileKey).toBe(oldSource);
    expect(rows.get(documentFields)).toHaveLength(1);
    expect(rows.get(documentStudioDrafts)).toHaveLength(1);
    expect(changes).toEqual([]);
  });

  it("does not change another owner's draft", async () => {
    expect(await attachDocumentFile(99, 5, replacement)).toBeUndefined();
    expect(mock.db.transaction).not.toHaveBeenCalled();
    expect(changes).toEqual([]);
  });
});
