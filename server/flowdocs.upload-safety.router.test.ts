import { beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import type { TrpcContext } from "./_core/context";

const mocks = vi.hoisted(() => ({
  getDocumentDetail: vi.fn(),
  attachDocumentFile: vi.fn(),
  storagePut: vi.fn(),
}));
vi.mock("./db", () => ({ ...mocks }));
vi.mock("./storage", () => ({ storagePut: mocks.storagePut }));
import { appRouter } from "./routers";

const identity = { id: 12, openId: "test", name: "QA", email: "qa@example.test", role: "user" as const, loginMethod: "google", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() };
const caller = () => appRouter.createCaller({ user: identity, req: { headers: {} }, res: {} } as TrpcContext);
const objects = new Map<string, Buffer>();

beforeEach(() => {
  vi.resetAllMocks();
  objects.clear();
  mocks.getDocumentDetail.mockResolvedValue({ document: { id: 5, status: "draft", fileKey: "12/documents/5/agreement.pdf" } });
  mocks.storagePut.mockImplementation(async (key: string, bytes: Buffer) => { objects.set(key, bytes); return { key, url: "/manus-storage/" + key }; });
  mocks.attachDocumentFile.mockResolvedValue({ document: { id: 5 } });
});

async function upload() {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  return { id: 5, fileName: "agreement.pdf", mimeType: "application/pdf" as const, dataBase64: Buffer.from(await pdf.save()).toString("base64") };
}

describe("PDF replacement storage safety", () => {
  it("uses immutable objects when the user uploads the same filename twice", async () => {
    const input = await upload();
    await caller().documents.attachFile(input);
    await caller().documents.attachFile(input);
    expect(objects.size).toBe(2);
    for (const key of objects.keys()) expect(key).toMatch(/^12\/documents\/5\/upload-[a-f0-9-]+-agreement\.pdf$/);
    expect(mocks.attachDocumentFile.mock.calls.map(call => call[2].fileKey)).toEqual([...objects.keys()]);
  });

  it("does not overwrite a sent source if the draft becomes uneditable during upload", async () => {
    const oldKey = "12/documents/5/agreement.pdf";
    const oldBytes = Buffer.from("original immutable source");
    objects.set(oldKey, oldBytes);
    mocks.attachDocumentFile.mockRejectedValue(new Error("Only draft documents can be edited"));
    await expect(caller().documents.attachFile(await upload())).rejects.toThrow("Only draft documents");
    expect(objects.get(oldKey)).toBe(oldBytes);
    expect(objects.size).toBe(2);
  });

  it("does not upload for another owner's or an already sent document", async () => {
    const input = await upload();
    for (const detail of [undefined, { document: { status: "pending" } }]) {
      mocks.getDocumentDetail.mockResolvedValue(detail);
      await expect(caller().documents.attachFile(input)).rejects.toThrow("Only draft documents");
    }
    expect(mocks.getDocumentDetail).toHaveBeenCalledWith(12, 5);
    expect(mocks.storagePut).not.toHaveBeenCalled();
  });

  it("rejects malformed PDFs before storage or draft mutation", async () => {
    await expect(caller().documents.attachFile({ ...(await upload()), dataBase64: Buffer.from("%PDF-not-valid").toString("base64") })).rejects.toThrow("valid PDF");
    expect(mocks.storagePut).not.toHaveBeenCalled();
    expect(mocks.attachDocumentFile).not.toHaveBeenCalled();
  });
});
