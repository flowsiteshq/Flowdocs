import { describe, expect, it } from "vitest";
import { filterInboxNotifications, markAllNotificationsRead, markNotificationRead, type InboxNotification, unreadNotificationCount } from "../shared/notificationInbox";

const notifications: InboxNotification[] = [
  { id: "a", category: "signing", title: "Signature completed", detail: "Document signed", time: "Now", unread: true },
  { id: "b", category: "document", title: "Document viewed", detail: "Document opened", time: "Today", unread: true },
  { id: "c", category: "workspace", title: "Workspace notice", detail: "Plan updated", time: "Yesterday", unread: false },
];

describe("Flowdocs notification inbox", () => {
  it("counts unread notifications", () => {
    expect(unreadNotificationCount(notifications)).toBe(2);
  });

  it("filters unread and category-specific inbox views", () => {
    expect(filterInboxNotifications(notifications, "unread").map((item) => item.id)).toEqual(["a", "b"]);
    expect(filterInboxNotifications(notifications, "signing").map((item) => item.id)).toEqual(["a"]);
  });

  it("marks an individual activity item as read without mutating the others", () => {
    const updated = markNotificationRead(notifications, "a");
    expect(updated[0]?.unread).toBe(false);
    expect(updated[1]?.unread).toBe(true);
  });

  it("marks the full inbox as read", () => {
    expect(unreadNotificationCount(markAllNotificationsRead(notifications))).toBe(0);
  });
});
