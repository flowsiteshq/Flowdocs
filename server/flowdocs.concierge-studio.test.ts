import { beforeEach, describe, expect, it, vi } from "vitest";
import { documents, documentStudioDrafts, documentFields, documentRecipients, documentEvents, documentSealLayouts } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";

const mocks = vi.hoisted(() => ({ db: { select: vi.fn(), update: vi.fn(), delete: vi.fn(), insert: vi.fn(), transaction: vi.fn() }, detail: vi.fn(), create: vi.fn(), storage: vi.fn(), pdf: vi.fn() }));
vi.mock("./db", () => ({ getDb: async () => mocks.db, getDocumentDetail: mocks.detail, createDocument: mocks.create }));
vi.mock("./storage", () => ({ storagePut: mocks.storage }));
vi.mock("./brandKit", () => ({ getBrandKit: async () => ({}) }));
vi.mock("./studioPdf", () => ({ buildStudioPdf: mocks.pdf }));
vi.mock("./teamAccess", () => ({ workspaceAccessForRequest: async (user: any) => ({ ownerId: user.id, owner: user, actor: user, role: "owner" }), requireWorkspaceRole: vi.fn() }));
import { studioRouter } from "./studio";

const user = { id: 12, name: "Example Owner", email: "owner@example.test", openId: "google:12", loginMethod: "google", role: "user" } as NonNullable<TrpcContext["user"]>;
const caller = (id = 12) => studioRouter.createCaller({ user: { ...user, id }, req: { headers: {} }, res: {} } as TrpcContext);
const source = "12/documents/5/studio-old.pdf";
const input = { id: 5, title: "Existing agreement", body: "Known agreement terms", prepare: true, quickSigners: [{ name: "Example Person", email: "person@example.test" }], expectedFileKey: source };
let document: Record<string, any>, tableRows: Map<unknown, any[]>, mutations: unknown[], race: "none" | "send" | "edit";

beforeEach(() => {
  vi.resetAllMocks(); race = "none"; mutations = [];
  document = { id: 5, ownerId: 12, title: input.title, status: "draft", fileKey: source, fileUrl: "/old.pdf", pageCount: 1 };
  tableRows = new Map<unknown, any[]>([[documentStudioDrafts, [{ documentId: 5, ownerId: 12, body: input.body }]], [documentFields, [{ id: 1, documentId: 5, fieldType: "signature", page: 1 }]], [documentRecipients, [{ id: 1, documentId: 5, name: "Old Person", email: "old@example.test", status: "pending" }]], [documentEvents, []], [documentSealLayouts, []]]);
  mocks.detail.mockImplementation(async (ownerId: number) => ownerId === 12 ? { document: { ...document }, recipients: tableRows.get(documentRecipients), fields: tableRows.get(documentFields) } : undefined);
  mocks.pdf.mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]), pageCount: 2, signingFields: [{ draftSignerOrder: 1, fieldType: "signature", page: 2 }, { draftSignerOrder: 1, fieldType: "date", page: 2 }] });
  mocks.storage.mockImplementation(async (key: string) => { if (race === "send") document.status = "pending"; if (race === "edit") document.fileKey = "12/documents/5/studio-concurrent.pdf"; return { key, url: "/new.pdf" }; });
  mocks.db.select.mockImplementation(() => ({ from: (table: unknown) => { const read = () => table === documents ? [document] : tableRows.get(table) || []; const query = { where: () => query, limit: async () => read(), for: async () => read(), then: (resolve: any, reject: any) => Promise.resolve(read()).then(resolve, reject) }; return query; } }));
  mocks.db.update.mockImplementation((table: unknown) => ({ set: (value: Record<string, any>) => ({ where: async () => { mutations.push(table); if (table === documents) Object.assign(document, value); return [{ affectedRows: 1 }]; } }) }));
  mocks.db.delete.mockImplementation((table: unknown) => ({ where: async () => { mutations.push(table); tableRows.set(table, []); } }));
  mocks.db.insert.mockImplementation((table: unknown) => ({ values: (value: any) => {
    const insert = async () => { mutations.push(table); tableRows.set(table, [...tableRows.get(table) || [], ...(Array.isArray(value) ? value : [value])]); return [{ insertId: 1 }]; };
    return { then: (resolve: any, reject: any) => insert().then(resolve, reject), onDuplicateKeyUpdate: async ({ set }: { set: any }) => { mutations.push(table); tableRows.set(table, [{ ...value, ...set }]); } };
  } }));
  mocks.db.transaction.mockImplementation(async operation => operation(mocks.db));
});

describe("Kai prepares an existing Studio document", () => {
  it("regenerates unchanged text with fields and replaces its draft recipients atomically", async () => {
    const first = await caller().save(input);
    expect(first.id).toBe(5); expect(first.pageCount).toBe(2); expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.pdf).toHaveBeenCalledWith(input.title, input.body, {}, ["Example Person"]);
    expect(tableRows.get(documentRecipients)).toHaveLength(1); expect(tableRows.get(documentRecipients)?.[0].email).toBe("person@example.test");
    expect(tableRows.get(documentFields)).toHaveLength(2); expect(tableRows.get(documentFields)?.every(field => field.page === 2)).toBe(true);
    expect(document.status).toBe("draft");
    await caller().save({ ...input, expectedFileKey: document.fileKey });
    expect(tableRows.get(documentRecipients)).toHaveLength(1); expect(tableRows.get(documentFields)).toHaveLength(2);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("keeps the original source and route if the document is sent while the PDF is being built", async () => {
    race = "send";
    await expect(caller().save(input)).rejects.toThrow("no longer editable");
    expect(document.fileKey).toBe(source); expect(tableRows.get(documentRecipients)?.[0].email).toBe("old@example.test"); expect(tableRows.get(documentFields)).toHaveLength(1); expect(mutations).toEqual([]);
  });
  it("does not overwrite a concurrent document edit with stale signing coordinates", async () => {
    race = "edit";
    await expect(caller().save(input)).rejects.toThrow("changed during preparation");
    expect(document.fileKey).toContain("studio-concurrent"); expect(tableRows.get(documentRecipients)?.[0].email).toBe("old@example.test"); expect(mutations).toEqual([]);
  });
  it("rejects an already stale file and another owner's document before exporting", async () => {
    await expect(caller().save({ ...input, expectedFileKey: "stale.pdf" })).rejects.toThrow("another tab");
    await expect(caller(99).save(input)).rejects.toThrow("Draft not found");
    expect(mocks.pdf).not.toHaveBeenCalled(); expect(mutations).toEqual([]);
  });
});
