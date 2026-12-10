import express from "express";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";

const mocks = vi.hoisted(() => ({ authenticateRequest: vi.fn(), canAccessStoredFile: vi.fn(), getDocumentDetail: vi.fn(), getDocumentSealLayout: vi.fn(), storageRead: vi.fn(), storageConfigured: vi.fn() }));
vi.mock("./_core/sdk", () => ({ sdk: { authenticateRequest: mocks.authenticateRequest } }));
vi.mock("./db", () => ({ canAccessStoredFile: mocks.canAccessStoredFile, getDocumentDetail: mocks.getDocumentDetail, getDocumentSealLayout: mocks.getDocumentSealLayout }));
vi.mock("./storage", () => ({ storageConfigured: mocks.storageConfigured, storageRead: mocks.storageRead, storageGetSignedUrl: vi.fn() }));
import { registerStorageProxy } from "./_core/storageProxy";

let server: Server | undefined;
afterEach(async () => {
  if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
  server = undefined;
  vi.resetAllMocks();
});

describe("document file authorization", () => {
  it("rejects unapproved access before attempting storage retrieval", async () => {
    mocks.authenticateRequest.mockRejectedValue(new Error("Authentication required"));
    mocks.canAccessStoredFile.mockResolvedValue(false);
    const app = express();
    registerStorageProxy(app);
    server = app.listen(0);
    await new Promise<void>(resolve => server!.once("listening", resolve));
    const port = (server.address() as AddressInfo).port;
    const response = await fetch(`http://127.0.0.1:${port}/manus-storage/test.pdf`);
    expect(response.status).toBe(404);
    expect(mocks.canAccessStoredFile).toHaveBeenCalledWith("test.pdf", undefined, undefined);
  });
});

describe("workspace PDF viewer", () => {
  async function request(query: string) {
    const app = express();
    registerStorageProxy(app);
    server = app.listen(0);
    await new Promise<void>(resolve => server!.once("listening", resolve));
    return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/documents/4/pdf${query}`);
  }
  it("requires workspace authentication", async () => {
    mocks.authenticateRequest.mockRejectedValue(new Error("Unauthenticated"));
    expect((await request("?version=signed")).status).toBe(401);
    expect(mocks.storageRead).not.toHaveBeenCalled();
  });
  it("does not retrieve another workspace's PDF", async () => {
    mocks.authenticateRequest.mockResolvedValue({id: 5});
    mocks.getDocumentDetail.mockResolvedValue(undefined);
    expect((await request("?version=original")).status).toBe(404);
    expect(mocks.getDocumentDetail).toHaveBeenCalledWith(5, 4);
    expect(mocks.storageRead).not.toHaveBeenCalled();
  });
  it("serves the exact original PDF inline", async () => {
    mocks.authenticateRequest.mockResolvedValue({id: 5});
    mocks.getDocumentDetail.mockResolvedValue({document: {title: "Agreement", fileKey: "original.pdf", completionKey: "signed.pdf"}});
    mocks.storageConfigured.mockReturnValue(true);
    mocks.storageRead.mockResolvedValue(Buffer.from("%PDF-1.7 original"));
    const response = await request("?version=original");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/pdf");
    expect(response.headers.get("content-disposition")).toBe('inline; filename="Agreement - original.pdf"');
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toBe("%PDF-1.7 original");
    expect(mocks.storageRead).toHaveBeenCalledWith("original.pdf");
  });
  it("downloads the signed PDF rather than the original", async () => {
    mocks.authenticateRequest.mockResolvedValue({id: 5});
    mocks.getDocumentDetail.mockResolvedValue({document: {title: "Agreement", fileKey: "original.pdf", completionKey: "signed.pdf"}});
    mocks.storageConfigured.mockReturnValue(true);
    mocks.storageRead.mockResolvedValue(Buffer.from("%PDF-1.7 signed"));
    const response = await request("?version=signed&download=1");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="Agreement - signed.pdf"');
    expect(await response.text()).toBe("%PDF-1.7 signed");
    expect(mocks.storageRead).toHaveBeenCalledWith("signed.pdf");
  });
  it("only delivers the clean preparation PDF to the owner of an editable draft",async()=>{
    mocks.authenticateRequest.mockResolvedValue({id:5});
    mocks.getDocumentDetail.mockResolvedValue({document:{title:"Draft",status:"draft",fileKey:"sealed.pdf"}});
    mocks.getDocumentSealLayout.mockResolvedValue({baseKey:"base.pdf"});
    mocks.storageConfigured.mockReturnValue(true);
    mocks.storageRead.mockResolvedValue(Buffer.from("%PDF-1.7 base"));
    const response=await request("?version=prepare");
    expect(response.status).toBe(200);
    expect(mocks.getDocumentSealLayout).toHaveBeenCalledWith(5,4);
    expect(mocks.storageRead).toHaveBeenCalledWith("base.pdf");
  });
  it("never serves the preparation source of a sent document",async()=>{
    mocks.authenticateRequest.mockResolvedValue({id:5});
    mocks.getDocumentDetail.mockResolvedValue({document:{title:"Sent",status:"pending",fileKey:"sealed.pdf"}});
    expect((await request("?version=prepare")).status).toBe(404);
    expect(mocks.getDocumentSealLayout).not.toHaveBeenCalled();
  });
  it("does not silently substitute an unsigned PDF", async () => {
    mocks.authenticateRequest.mockResolvedValue({id: 5});
    mocks.getDocumentDetail.mockResolvedValue({document: {title: "Agreement", fileKey: "original.pdf"}});
    expect((await request("?version=signed")).status).toBe(404);
    expect(mocks.storageRead).not.toHaveBeenCalled();
  });
});
