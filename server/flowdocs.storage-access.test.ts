import express from "express";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";

const mocks = vi.hoisted(() => ({ authenticateRequest: vi.fn(), canAccessStoredFile: vi.fn() }));
vi.mock("./_core/sdk", () => ({ sdk: { authenticateRequest: mocks.authenticateRequest } }));
vi.mock("./db", () => ({ canAccessStoredFile: mocks.canAccessStoredFile }));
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
