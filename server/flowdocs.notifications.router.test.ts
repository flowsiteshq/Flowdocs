import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

const dbMocks = vi.hoisted(() => ({
  listNotificationsForOwner: vi.fn(),
  markNotificationReadForOwner: vi.fn(),
  markAllNotificationsReadForOwner: vi.fn(),
}));

vi.mock("./db", () => dbMocks);

import { appRouter } from "./routers";

function createContext(): TrpcContext {
  return {
    user: { id: 21, openId: "notifications-user", name: "Inbox Owner", email: "owner@example.com", loginMethod: "manus", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: { headers: {}, protocol: "https" } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("notifications router", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns persisted signing activity through the notifications list path", async () => {
    const event = { id: 71, ownerId: 21, documentId: 44, category: "signing" as const, title: "Document completed", detail: "All recipients have completed signing", destination: "/documents/44", isRead: false, createdAt: new Date("2026-08-12T00:00:00Z") };
    dbMocks.listNotificationsForOwner.mockResolvedValue([event]);
    const result = await appRouter.createCaller(createContext()).notifications.list();
    expect(dbMocks.listNotificationsForOwner).toHaveBeenCalledWith(21);
    expect(result).toEqual([event]);
  });

  it("persists individual and bulk read actions through the notifications procedures", async () => {
    dbMocks.markNotificationReadForOwner.mockResolvedValue({ id: 71, isRead: true });
    dbMocks.markAllNotificationsReadForOwner.mockResolvedValue([]);
    const caller = appRouter.createCaller(createContext());
    await caller.notifications.markRead({ id: 71 });
    await caller.notifications.markAllRead();
    expect(dbMocks.markNotificationReadForOwner).toHaveBeenCalledWith(21, 71);
    expect(dbMocks.markAllNotificationsReadForOwner).toHaveBeenCalledWith(21);
  });
});
