import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

const dbMocks = vi.hoisted(() => ({ getSigningRequest: vi.fn() }));
vi.mock("./db", () => dbMocks);

import { appRouter } from "./routers";

function context(): TrpcContext {
  return { user: null, req: { headers: {}, protocol: "https" } as TrpcContext["req"], res: {} as TrpcContext["res"] };
}

describe("public signing links", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns null for an unavailable signing token instead of undefined query data", async () => {
    dbMocks.getSigningRequest.mockResolvedValue(undefined);
    const result = await appRouter.createCaller(context()).signing.get({ token: "1234567890123456" });
    expect(result).toBeNull();
  });
});
