import { FlowBrand } from "./FlowBrand";
import { FLOWDOCS_PLANS } from "../../../shared/plans";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Bell,
  Crown, CreditCard, CircleHelp, Sun, Moon, Search, ArrowRight,
  Sparkles,
  BookOpenText,
  ChevronDown,
  FileText, Inbox,
  FilePenLine,
  Signature,
  Stamp,
  Wallet,
  FolderKanban,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  UsersRound,
  Settings2, ShieldCheck, MessageSquare, ClipboardCheck,
  X, LogOut,
} from "lucide-react";
import { Fragment, useState, useEffect, createContext } from "react";
import "./workspace-sidebar.css";
import { toast } from "sonner";
import { useLocation } from "wouter";
import WorkspaceSwitcher from "./WorkspaceSwitcher";

const studioItems = [
  { label: "Document Studio", path: "/studio", icon: FilePenLine },
  { label: "Signature Studio", path: "/signature-studio", icon: Signature },
  { label: "Brand & Seal Studio", path: "/settings/branding", icon: Stamp },
];

const navItems = [
  { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
  { label: "Kai AI", path: "/kai", icon: Sparkles },
  ...studioItems,
  { label: "Waiver Suite", path: "/waivers", icon: ClipboardCheck },
  { label: "FlowDocs Pay", path: "/pay", icon: Wallet },
  { label: "Documents", path: "/documents", icon: FileText },
  { label: "Received & signed", path: "/documents/received", icon: Inbox },
  { label: "Templates", path: "/templates", icon: FolderKanban },
  { label: "Contacts", path: "/contacts", icon: BookOpenText },
  { label: "Team", path: "/team", icon: UsersRound },
  { label: "Billing", path: "/billing", icon: CreditCard },
  { label: "Settings", path: "/settings", icon: Settings2 },
  { label: "Feedback", path: "/feedback", icon: MessageSquare },
  { label: "Admin Center", path: "/admin", icon: ShieldCheck },
];

export function FlowMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className={`flow-mark ${inverse ? "flow-mark-inverse" : ""}`}>
      <FlowBrand inverse={inverse}/>
    </div>
  );
}


export const DocumentDrop = createContext<{file:File;consume:()=>void}|null>(null);
function droppedDocument(files:FileList){
  if(files.length!==1)throw new Error("Drop one file at a time.");
  const file=files[0];
  if(!/\.(pdf|docx|txt)$/i.test(file.name))throw new Error("Choose a PDF, Word (.docx), or text (.txt) file.");
  if(!file.size)throw new Error("This file is empty. Choose a saved document.");
  if(/\.pdf$/i.test(file.name)&&file.size>20000000)throw new Error("Choose a PDF smaller than 20 MB.");
  if(/\.txt$/i.test(file.name)&&file.size>240000)throw new Error("Choose a text file smaller than 240 KB.");
  return file;
}
export default function FlowdocsShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(() => studioItems.some(item => location === item.path || location.startsWith(item.path + "/")));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("flowdocs_sidebar_collapsed") === "true");
  const toggleSidebar = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    localStorage.setItem("flowdocs_sidebar_collapsed", String(next));
  };
  const [dark,setDark]=useState(()=>localStorage.getItem("flowdocs_workspace_theme")==="dark");
  const [search,setSearch]=useState("");
  const workspace=trpc.workspace.preferences.useQuery(undefined,{enabled:!!user,retry:false});
  const workspaceAccess=trpc.team.current.useQuery(undefined,{enabled:!!user,retry:false});
  const status=trpc.subscriptions.status.useQuery(undefined,{enabled:!!user,retry:false});
  const owner=trpc.subscriptions.ownerTest.useQuery(undefined,{enabled:!!user});
  const notifications=trpc.notifications.list.useQuery(undefined,{enabled:!!user});

  const [dragging,setDragging]=useState(false);
  const [dropped,setDropped]=useState<File|null>(null);
  useEffect(()=>{
    if(!user)return;
    let depth=0;
    const reset=()=>{depth=0;setDragging(false)};
    const external=(e:DragEvent)=>e.dataTransfer?.types.includes("Files");
    const enter=(e:DragEvent)=>{if(external(e)){e.preventDefault();depth++;setDragging(true)}};
    const leave=(e:DragEvent)=>{if(depth&&(--depth===0||!e.relatedTarget&&e.clientX===0&&e.clientY===0))reset()};
    const over=(e:DragEvent)=>{if(external(e)){e.preventDefault();e.dataTransfer!.dropEffect="copy"}};
    const drop=(e:DragEvent)=>{
      reset();
      if(!external(e)&&!e.dataTransfer?.files.length)return;
      e.preventDefault();e.stopPropagation();
      try{
        const file=droppedDocument(e.dataTransfer!.files);
        if(workspaceAccess.isError||workspaceAccess.isLoading)throw new Error("Wait until your workspace is ready, then drop the file again.");
        if(dropped||document.querySelector('dialog[open],[role="alertdialog"],[role="dialog"][data-state="open"]'))throw new Error("Finish the current step before dropping a file.");
        if(!["/dashboard","/documents","/create"].includes(location)&&!window.confirm("Open this file as a new document? Unsaved changes on this screen may be lost. Cancel to stay and save first."))return;
        setDropped(file);setMenuOpen(false);setSearch("");
        if(location!=="/create")setLocation("/create");
      }catch(err){toast.error(err instanceof Error?err.message:"Choose a document to upload.")}
    };
    window.addEventListener("dragenter",enter,true);
    window.addEventListener("dragleave",leave,true);
    window.addEventListener("dragover",over,true);
    window.addEventListener("drop",drop,true);
    window.addEventListener("dragend",reset);window.addEventListener("blur",reset);
    return ()=>{
      window.removeEventListener("dragenter",enter,true);
      window.removeEventListener("dragleave",leave,true);
      window.removeEventListener("dragover",over,true);
      window.removeEventListener("drop",drop,true);
      window.removeEventListener("dragend",reset);window.removeEventListener("blur",reset);
    };
  },[user,location,setLocation,dropped,workspaceAccess.isError,workspaceAccess.isLoading]);
  useEffect(()=>{if(location!=="/create"||!user)setDropped(null)},[location,user?.id]);
  const searchEnabled=!!user&&search.trim().length>=2;
  const docs=trpc.documents.list.useQuery(undefined,{enabled:searchEnabled});
  const templates=trpc.templates.list.useQuery(undefined,{enabled:searchEnabled});
  const contacts=trpc.contacts.list.useQuery(undefined,{enabled:searchEnabled});
  const searchTerm=search.trim().toLowerCase();
  const searchResults=[
    ...(docs.data??[]).filter(d=>d.title.toLowerCase().includes(searchTerm)).map(d=>({id:"doc-"+d.id,title:d.title,kind:"Document",path:"/documents/"+d.id})),
    ...(templates.data??[]).filter(t=>t.name.toLowerCase().includes(searchTerm)).map(t=>({id:"template-"+t.id,title:t.name,kind:"Template",path:"/templates"})),
    ...(contacts.data??[]).filter(c=>(c.name+" "+c.email).toLowerCase().includes(searchTerm)).map(c=>({id:"contact-"+c.id,title:c.name,kind:"Contact",path:"/contacts"})),
  ].slice(0,8);
  const plan=status.data?.active&&status.data.planId?FLOWDOCS_PLANS[status.data.planId]:null;
  const usage=status.data?.usage;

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

  const utilityLabels: Record<string, string> = { "/create": "Create document", "/help": "Guides & resources", "/notifications": "Notifications", "/activity": "Activity" };
  const activePath = navItems.filter(item=>location===item.path||location.startsWith(item.path+"/")).sort((a,b)=>b.path.length-a.path.length)[0]?.path;
  const activeLabel = navItems.find(item=>item.path===activePath)?.label ?? utilityLabels[location] ?? "Workspace";
  const navigate = (path: string) => { setLocation(path); setMenuOpen(false); setSearch(""); };
  const signOut = async () => {
    try {
      await logout();
      // A full navigation clears the previous account's in-memory query cache.
      window.location.replace("/login");
    } catch {
      toast.error("Unable to sign out. Please retry.");
    }
  };

  return (
    <div className={`app-frame fd-workspace ${sidebarCollapsed?"fd-sidebar-collapsed":""} ${dark?"fd-workspace-dark":""} ${location==="/dashboard"?"fd-workspace-overview":""}`}>
      {dragging&&<div role="status" style={{position:"fixed",inset:0,zIndex:2147483646,pointerEvents:"none",display:"grid",placeItems:"center",background:"#06244c77"}}><div style={{background:"white",border:"2px dashed #1768dd",padding:"32px 44px",borderRadius:18,color:"#10294b",textAlign:"center"}}><FileText size={32} style={{margin:"0 auto 10px"}}/><strong>Drop to start a new document</strong><p>One PDF, Word (.docx) or text file</p></div></div>}
      <aside id="flowdocs-workspace-nav" className={`app-sidebar ${menuOpen ? "app-sidebar-open" : ""}`}>
        <div className="sidebar-head"><div><FlowMark inverse/><div className="workspace-context"><span title={workspace.data?.organizationName||undefined}>{workspace.data?.organizationName||"ORGANIZATION WORKSPACE"}</span><button type="button" title="Edit workspace profile" aria-label={`Edit workspace profile: ${workspace.data?.workspaceName??"Default workspace"}`} onClick={()=>navigate("/settings")}><span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{workspace.data?.workspaceName??"Default workspace"}</span><Settings2 size={14} aria-hidden="true" style={{flexShrink:0}} /></button></div></div><button className="mobile-menu-close" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={18} /></button></div>
        <button className="new-document-button" title="New document" aria-label="New document" onClick={() => navigate("/create")}><Plus size={17} /><span>New document</span></button>
        <WorkspaceSwitcher />
        <nav className="main-nav" aria-label="Main navigation">
          <span className="nav-label">WORKSPACE</span>
          {navItems.map(({ label, path, icon: Icon }) => {
            if (path === "/admin" && user.role !== "admin") return null;
            if ((path === "/billing" || path === "/pay") && workspaceAccess.data && workspaceAccess.data.role !== "owner") return null;
            if (path === "/settings" && workspaceAccess.data?.role === "member") return null;
            const isStudio = studioItems.some(item => item.path === path);
            if (isStudio && path !== studioItems[0].path) return null;
            const navButton = (item: typeof navItems[number]) => <button key={item.path} title={item.label} aria-label={item.label} aria-current={activePath===item.path ? "page" : undefined} className={activePath===item.path ? "nav-item nav-item-active" : "nav-item"} onClick={() => navigate(item.path)}><item.icon size={17}/><span>{item.label}</span></button>;
            if (!isStudio) return navButton({label, path, icon: Icon});
            return <Fragment key="design-studio">
              <button type="button" className="nav-item fd-studio-group" title="Design Studio" aria-label="Design Studio" aria-expanded={studioOpen} aria-controls="design-studio-submenu" onClick={() => setStudioOpen(open => !open)}>
                <FilePenLine size={17}/><span>Design Studio</span><ChevronDown size={14} className={studioOpen ? "fd-studio-chevron-open" : ""}/>
              </button>
              {studioOpen && <div id="design-studio-submenu" className="fd-studio-submenu">{studioItems.filter(item => item.path !== "/settings/branding" || workspaceAccess.data?.role !== "member").map(navButton)}</div>}
            </Fragment>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="fd-sidebar-plan"><div><Crown size={19}/><strong>{owner.data?"Owner workspace":status.isPending||owner.isPending?"Checking plan…":status.isError?"Plan unavailable":plan?.name??(status.data?.active?"Active subscription":"Free workspace")}</strong></div>{usage&&!owner.data?<><small>{usage.sent} of {usage.limit} documents used</small><div className="fd-sidebar-progress"><span style={{width:Math.min(100,usage.sent/usage.limit*100)+"%"}}/></div></>:<small>{owner.data?"Owner testing access":status.data?.active?"Subscription active":"Explore before subscribing"}</small>}{workspaceAccess.data?.role === "owner" ? <button onClick={()=>navigate("/billing")}>{status.data?.active?"Manage plan":"View plans"}<ArrowRight size={15}/></button> : <small>Billing is managed by the owner.</small>}</div>
          <div className="fd-compact-utilities">
            {workspaceAccess.data?.role === "owner" && <button className="nav-item" title="Manage subscription" aria-label="Manage subscription" onClick={()=>navigate("/billing")}><Crown size={19}/></button>}
            <button className="nav-item" title="Guides & resources" aria-label="Guides & resources" onClick={()=>navigate("/help")}><CircleHelp size={19}/></button>
          </div>
          <div className="help-box"><span>FLOWDOCS SUPPORT</span><button onClick={() => navigate("/help")}>Guides & resources <span>→</span></button></div>
          <button className="profile-summary" title={user.name ?? "Account settings"} aria-label="Workspace account settings" onClick={() => navigate("/settings")}>
            <Avatar className="sidebar-profile-avatar"><AvatarFallback>{user.name?.trim().split(/\s+/).slice(0, 2).map(n => n[0]).join("").toUpperCase() || "FD"}</AvatarFallback></Avatar>
            <span className="sidebar-profile-details"><strong>{user.name ?? "Flowdocs user"}</strong><small>{workspaceAccess.data?.role === "owner" ? "Workspace owner" : workspaceAccess.data?.role === "admin" ? "Workspace admin" : "Workspace member"}</small></span><ChevronDown size={14} className="sidebar-profile-chevron" />
          </button>
          <button type="button" className="nav-item fd-workspace-signout" title="Sign out" aria-label="Sign out" onClick={()=>void signOut()}><LogOut size={18}/><span>Sign out</span></button>
        </div>
      </aside>
      {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <section className="app-content">
        <header className="app-topbar">
          <div className="topbar-title"><button className="mobile-menu-button" aria-label="Open navigation" aria-controls="flowdocs-workspace-nav" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={19} /></button><button type="button" className="fd-sidebar-toggle icon-button" title={sidebarCollapsed?"Expand menu":"Collapse menu"} aria-label={sidebarCollapsed?"Expand menu":"Collapse menu"} aria-controls="flowdocs-workspace-nav" aria-expanded={!sidebarCollapsed} onClick={toggleSidebar}>{sidebarCollapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}</button><span className="eyebrow">FLOWDOCS</span><span className="topbar-slash">/</span><strong>{activeLabel}</strong></div>
          <div className="topbar-actions">
            <div className="fd-top-search"><Search size={18}/><input aria-label="Search documents, templates, or contacts" placeholder="Search your workspace…" value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")setSearch("");if(e.key==="Enter"&&searchResults[0])navigate(searchResults[0].path);}}/>{searchEnabled&&<div className="fd-search-results">{docs.isFetching||templates.isFetching||contacts.isFetching?<p>Searching…</p>:searchResults.length?searchResults.map(r=><button key={r.id} onClick={()=>navigate(r.path)}><strong>{r.title}</strong><small>{r.kind}</small></button>):<p>{docs.isError||templates.isError||contacts.isError?"Some search results unavailable":"No matches found"}</p>}</div>}</div>
            <button className="icon-button" aria-label="Notifications" onClick={() => navigate("/notifications")}><Bell size={19} />{notifications.data?.some(n=>!n.isRead)&&<span className="notification-dot" />}</button>
            <button className="icon-button" aria-label="Help and resources" onClick={()=>navigate("/help")}><CircleHelp size={19}/></button>
            <button className="icon-button fd-theme-button" aria-label={dark?"Switch to light mode":"Switch to dark mode"} onClick={()=>{setDark(!dark);localStorage.setItem("flowdocs_workspace_theme",!dark?"dark":"light");}}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
            <button type="button" className="icon-button fd-top-signout" title="Sign out" aria-label="Sign out of FlowDocs" onClick={()=>void signOut()}><LogOut size={19}/></button>
            <button aria-label="Account settings" onClick={()=>navigate("/settings")}><Avatar className="top-avatar"><AvatarFallback>{user.name?.split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase() ?? "FD"}</AvatarFallback></Avatar></button>
          </div>
        </header>
        <main className="workspace-content">{workspaceAccess.isError && location !== "/admin" ? <section className="panel p-6" role="alert"><h1 className="text-2xl font-semibold">Choose an available workspace</h1><p className="mt-3">{workspaceAccess.error.message}</p><p className="mt-3">Use the Active workspace menu to return to your workspace.</p></section> : workspaceAccess.data && (((location === "/billing" || location === "/pay") && workspaceAccess.data.role !== "owner") || (location.startsWith("/settings") && workspaceAccess.data.role === "member")) ? <section className="panel p-6"><h1 className="text-2xl font-semibold">Managed by your workspace {location.startsWith("/settings") ? "administrator" : "owner"}</h1><p className="mt-3">Your role gives you access to document and waiver workflows. Ask the workspace owner to update these settings.</p><Button className="mt-5" onClick={() => navigate("/dashboard")}>Back to overview</Button></section> : <DocumentDrop.Provider value={dropped?{file:dropped,consume:()=>setDropped(null)}:null}>{children}</DocumentDrop.Provider>}</main>
      </section>
    </div>
  );
}
