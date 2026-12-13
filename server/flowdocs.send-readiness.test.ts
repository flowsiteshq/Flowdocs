import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { documents, documentStudioDrafts, documentFields, documentRecipients, documentEvents, notifications, users, payRequests } from "../drizzle/schema";

const mock = vi.hoisted(() => ({ db: { select: vi.fn(), update: vi.fn(), delete: vi.fn(), insert: vi.fn(), transaction: vi.fn() } }));
vi.mock("drizzle-orm/mysql2", () => ({ drizzle: () => mock.db }));
import { sendDocument } from "./db";

let body: string;
let document: Record<string, unknown>;
let recipients: Array<Record<string, unknown>>;
let fields: Array<Record<string, unknown>>;

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("DATABASE_URL", "mysql://synthetic:synthetic@localhost/synthetic");
  body = "A complete fictional document for review, with no missing terms.";
  document = { id: 5, ownerId: 12, title: "QA agreement", status: "draft", fileKey: "12/documents/5/studio-unique.pdf", fileUrl: "/source.pdf", pageCount: 1 };
  recipients = [];
  fields = [{ id: 8, documentId: 5, fieldType: "signature", draftSignerOrder: 1, isRequired: true, page: 1, recipientId: null }];
  mock.db.select.mockImplementation(() => ({ from: (table: unknown) => {
    const read = () => {
      if (table === users) return [{ id: 12 }];
      if (table === documents) return [document];
      if (table === documentStudioDrafts) return [{ ownerId: 12, documentId: 5, body, templateFill: null }];
      if (table === documentRecipients) return recipients;
      if (table === documentFields) return fields;
      if ([documentEvents, notifications, payRequests].includes(table as never)) return [];
      throw new Error("Unexpected query");
    };
    const query = { where: () => query, for: async () => read(), orderBy: async () => read(), limit: async () => read(), then: (resolve: (value: unknown) => unknown) => Promise.resolve(read()).then(resolve) };
    return query;
  } }));
  mock.db.update.mockImplementation((table: unknown) => ({ set: (value: Record<string, unknown>) => ({ where: async () => {
    if (table === documents) Object.assign(document, value);
    if (table === documentFields) fields = fields.map(field => ({ ...field, ...value }));
    return [{ affectedRows: 1 }];
  } }) }));
  mock.db.delete.mockImplementation((table: unknown) => ({ where: async () => { if (table === documentRecipients) recipients = []; } }));
  mock.db.insert.mockImplementation((table: unknown) => ({ values: async (value: unknown) => {
    if (table === documentRecipients) recipients = (value as Array<Record<string, unknown>>).map((row, i) => ({ id: 30 + i, ...row }));
    return [{ insertId: 1 }];
  } }));
  mock.db.transaction.mockImplementation(async (fn: (tx: typeof mock.db) => unknown) => fn(mock.db));
});
afterEach(() => vi.unstubAllEnvs());

const send = () => sendDocument(12, 5, undefined, [{ name: "QA Signer", email: "qa@example.test", signingOrder: 1 }], [{ fieldId: 8, signingOrder: 1 }]);

describe("final send readiness", () => {
  it("blocks generic AI placeholders even when an incomplete draft bypasses the Studio editor", async () => {
    body = "The services will begin on [Effective date] for [Client legal name].";
    await expect(send()).rejects.toThrow("Complete the marked document details");
    expect(document.status).toBe("draft");
    expect(mock.db.delete).not.toHaveBeenCalled();
    expect(mock.db.insert).not.toHaveBeenCalled();
  });

  it("also blocks saved catalog placeholders", async () => {
    body = "Services are provided to [Client name and address].";
    await expect(send()).rejects.toThrow("Complete the marked document details");
    expect(document.status).toBe("draft");
  });

  it("allows reviewed text with numeric citations and ordinary Markdown links", async () => {
    body = "The fictional terms refer to section [1] and the [reference](https://example.test). All material details are complete.";
    const result = await send();
    expect(result?.document.status).toBe("pending");
    expect(result?.recipients).toHaveLength(1);
    expect(result?.fields[0].recipientId).toBe(result?.recipients[0].id);
  });
});
