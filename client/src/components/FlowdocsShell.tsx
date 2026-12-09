import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Bell,
  Sparkles,
  BookOpenText,
  ChevronDown,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Plus,
  UsersRound,
  Settings2,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

const navItems = [
  { label: "Kai AI", path: "/kai", icon: Sparkles },
  { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
  { label: "Documents", path: "/documents", icon: FileText },
  { label: "Templates", path: "/templates", icon: FolderKanban },
  { label: "Contacts", path: "/contacts", icon: BookOpenText },
  { label: "Team", path: "/team", icon: UsersRound },
  { label: "Settings", path: "/settings", icon: Settings2 },
];

export function FlowMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className={`flow-mark ${inverse ? "flow-mark-inverse" : ""}`}>
      <span className="flow-mark-symbol"><i /><i /><i /></span>
      <span>flowdocs</span>
    </div>
  );
}

export default function FlowdocsShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [location, setLocation] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const utils = trpc.useUtils();
  const createDocument = trpc.documents.create.useMutation({
    onSuccess: document => {
      utils.documents.list.invalidate();
      if (document) {
        toast.success("New document draft created.");
        setLocation(`/prepare/${document.id}`);
        setMenuOpen(false);
      }
    },
    onError: () => toast.error("We couldn't create a new document draft."),
  });

  if (loading) return <div className="app-loading"><span className="loader-dot" /> Loading your workspace</div>;
  if (!user) {
    return (
      <div className="auth-gate">
        <FlowMark />
        <div className="auth-gate-card">
          <span className="eyebrow">FLOWDOCS WORKSPACE</span>
          <h1>Your documents, at your command.</h1>
          <p>Sign in to open your secure workspace, prepare documents, and manage every signature request.</p>
          <Button className="flow-button flow-button-dark" onClick={() => startLogin(location)}>Sign in to workspace</Button>
          <button className="text-link" onClick={() => setLocation("/")}>Return to the website</button>
        </div>
      </div>
    );
  }

  const utilityLabels: Record<string, string> = { "/help": "Guides & resources", "/notifications": "Notifications", "/activity": "Activity" };
  const activeLabel = navItems.find((item) => location.startsWith(item.path))?.label ?? utilityLabels[location] ?? "Workspace";
  const navigate = (path: string) => { setLocation(path); setMenuOpen(false); };

  return (
    <div className="app-frame">
      <aside className={`app-sidebar ${menuOpen ? "app-sidebar-open" : ""}`}>
        <div className="sidebar-head"><div><FlowMark /><div className="workspace-context"><span>ORGANIZATION WORKSPACE</span><button>Default workspace <ChevronDown size={12} /></button></div></div><button className="mobile-menu-close" onClick={() => setMenuOpen(false)}><X size={18} /></button></div>
        <button className="new-document-button" disabled={createDocument.isPending} onClick={() => createDocument.mutate({ title: "Untitled Flowdocs agreement" })}><Plus size={17} /> {createDocument.isPending ? "Creating…" : "New document"}</button>
        <nav className="main-nav" aria-label="Main navigation">
          <span className="nav-label">WORKSPACE</span>
          {navItems.map(({ label, path, icon: Icon }) => (
            <button key={path} className={location.startsWith(path) ? "nav-item nav-item-active" : "nav-item"} onClick={() => navigate(path)}>
              <Icon size={17} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-box"><span>FLOWDOCS SUPPORT</span><button onClick={() => navigate("/help")}>Guides & resources <span>→</span></button></div>
          <button className="profile-summary" onClick={() => navigate("/settings")}>
            <Avatar><AvatarFallback>{user.name?.slice(0, 2).toUpperCase() ?? "FD"}</AvatarFallback></Avatar>
            <span><strong>{user.name ?? "Flowdocs user"}</strong><small>Workspace member</small></span><ChevronDown size={14} />
          </button>
        </div>
      </aside>
      {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <section className="app-content">
        <header className="app-topbar">
          <div className="topbar-title"><button className="mobile-menu-button" onClick={() => setMenuOpen(true)}><Menu size={19} /></button><span className="eyebrow">FLOWDOCS</span><span className="topbar-slash">/</span><strong>{activeLabel}</strong></div>
          <div className="topbar-actions"><button className="icon-button" aria-label="Notifications" onClick={() => navigate("/notifications")}><Bell size={18} /><span className="notification-dot" /></button><Avatar className="top-avatar"><AvatarFallback>{user.name?.slice(0, 2).toUpperCase() ?? "FD"}</AvatarFallback></Avatar></div>
        </header>
        <main className="workspace-content">{children}</main>
      </section>
    </div>
  );
}
