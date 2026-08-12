import { BellRing, CheckCheck, ChevronRight, Eye, FileCheck2, FileText, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { filterInboxNotifications, type InboxNotification, type NotificationFilter, unreadNotificationCount } from "../../../shared/notificationInbox";
import "./notifications-inbox.css";

const filters: Array<{ id: NotificationFilter; label: string }> = [
  { id: "all", label: "All activity" },
  { id: "unread", label: "Unread" },
  { id: "signing", label: "Signing" },
  { id: "document", label: "Documents" },
  { id: "workspace", label: "Workspace" },
];

function ActivityIcon({ category }: { category: InboxNotification["category"] }) {
  if (category === "signing") return <FileCheck2 size={17} />;
  if (category === "document") return <Eye size={17} />;
  return <ShieldCheck size={17} />;
}

function relativeTime(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60_000));
  if (minutes < 2) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1_440) return "Today";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function NotificationsInbox() {
  const [, setLocation] = useLocation();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const utils = trpc.useUtils();
  const inbox = trpc.notifications.list.useQuery();
  const markReadMutation = trpc.notifications.markRead.useMutation({ onSuccess: () => utils.notifications.list.invalidate() });
  const markAllMutation = trpc.notifications.markAllRead.useMutation({ onSuccess: () => utils.notifications.list.invalidate() });
  const notifications = useMemo<InboxNotification[]>(() => (inbox.data ?? []).map((notification) => ({ id: notification.id, category: notification.category, title: notification.title, detail: notification.detail, time: relativeTime(notification.createdAt), unread: !notification.isRead, documentId: notification.documentId ?? undefined, destination: notification.destination ?? undefined })), [inbox.data]);
  const visibleNotifications = useMemo(() => filterInboxNotifications(notifications, filter), [filter, notifications]);
  const unreadCount = unreadNotificationCount(notifications);
  const markRead = (id: string | number) => { if (typeof id === "number") markReadMutation.mutate({ id }); };
  const openItem = (notification: InboxNotification) => {
    markRead(notification.id);
    if (notification.documentId) setLocation(`/documents/${notification.documentId}`);
    else if (notification.destination) setLocation(notification.destination);
  };

  return <div className="inbox-page"><div className="inbox-heading"><div><p className="eyebrow">NOTIFICATIONS</p><h1>Activity inbox</h1><p>Review document, signing, and workspace events as they happen.</p></div><div className="inbox-heading-mark"><BellRing size={22} /><span>{unreadCount}</span></div></div><section className="inbox-panel"><div className="inbox-toolbar"><div className="inbox-filters" role="tablist" aria-label="Notification filters">{filters.map((item) => <button key={item.id} role="tab" aria-selected={filter === item.id} className={filter === item.id ? "inbox-filter active" : "inbox-filter"} onClick={() => setFilter(item.id)}>{item.label}{item.id === "unread" && unreadCount > 0 ? <b>{unreadCount}</b> : null}</button>)}</div><button className="mark-all-button" disabled={unreadCount === 0 || markAllMutation.isPending} onClick={() => markAllMutation.mutate()}><CheckCheck size={15} /> {markAllMutation.isPending ? "Updating…" : "Mark all read"}</button></div>{inbox.isLoading ? <div className="inbox-empty"><BellRing size={22} /><strong>Loading activity</strong><span>Flowdocs is collecting the latest document and workspace events.</span></div> : inbox.isError ? <div className="inbox-empty"><ShieldCheck size={22} /><strong>We couldn’t load activity</strong><span>Try refreshing this page to reconnect to your workspace activity.</span></div> : <><div className="inbox-summary"><span>{visibleNotifications.length} {visibleNotifications.length === 1 ? "event" : "events"}</span>{unreadCount > 0 ? <strong>{unreadCount} unread</strong> : <strong>All caught up</strong>}</div><div className="notification-list" aria-live="polite">{visibleNotifications.length ? visibleNotifications.map((notification) => <article key={notification.id} className={notification.unread ? "notification-item unread" : "notification-item"}><button className="notification-content" disabled={markReadMutation.isPending} onClick={() => markRead(notification.id)} aria-label={`Mark ${notification.title} as read`}><span className="notification-icon"><ActivityIcon category={notification.category} /></span><span className="notification-copy"><span className="notification-topline"><small>{notification.category.toUpperCase()}</small>{notification.unread ? <i>NEW</i> : null}</span><strong>{notification.title}</strong><span>{notification.detail}</span><time>{notification.time}</time></span></button><button className="notification-open" onClick={() => openItem(notification)}>Open <ChevronRight size={15} /></button></article>) : <div className="inbox-empty"><FileText size={22} /><strong>No matching activity</strong><span>{filter === "all" ? "New document and signing events will appear here as your workflow moves forward." : "Change a filter or return to all activity to review other workspace events."}</span></div>}</div></>}</section></div>;
}
