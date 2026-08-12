export type NotificationCategory = "signing" | "document" | "workspace";
export type NotificationFilter = "all" | "unread" | NotificationCategory;

export type InboxNotification = {
  id: string | number;
  category: NotificationCategory;
  title: string;
  detail: string;
  time: string;
  unread: boolean;
  documentId?: number;
  destination?: string;
};

export function filterInboxNotifications(notifications: InboxNotification[], filter: NotificationFilter) {
  if (filter === "all") return notifications;
  if (filter === "unread") return notifications.filter((notification) => notification.unread);
  return notifications.filter((notification) => notification.category === filter);
}

export function unreadNotificationCount(notifications: InboxNotification[]) {
  return notifications.filter((notification) => notification.unread).length;
}

export function markNotificationRead(notifications: InboxNotification[], notificationId: string | number) {
  return notifications.map((notification) => notification.id === notificationId ? { ...notification, unread: false } : notification);
}

export function markAllNotificationsRead(notifications: InboxNotification[]) {
  return notifications.map((notification) => ({ ...notification, unread: false }));
}
