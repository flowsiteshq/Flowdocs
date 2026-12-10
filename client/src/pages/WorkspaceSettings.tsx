import { useEffect, useState, type ReactNode } from "react";
import { useLocation, Link } from "wouter";
import { ArrowRight, Building2, CheckCircle2, ChevronRight, CreditCard, Crown, FileText, LifeBuoy, LockKeyhole, LogOut, Settings2, ShieldCheck, Sparkles, Stamp, UsersRound } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { FLOWDOCS_PLANS, monthlyUsageWindow, PLAN_LIST, KAI_LIMITS } from "../../../shared/plans";
import { toast } from "sonner";
import "./workspace-settings.css";

function Header({title,description,icon}:{title:string;description:string;icon:ReactNode}) {
  return <header className="fd-settings-heading"><div><span className="fd-settings-kicker">WORKSPACE MANAGEMENT</span><h1>{title}</h1><p>{description}</p></div><div className="fd-settings-header-icon">{icon}</div></header>;
}
const tabs = [{path:"/settings",label:"Workspace profile",Icon:Building2},{path:"/settings/branding",label:"Brand & seal",Icon:Stamp},{path:"/settings/security",label:"Security",Icon:ShieldCheck},{path:"/billing",label:"Billing & usage",Icon:CreditCard}];
function Tabs({active}:{active:string}) {return <nav className="fd-settings-tabs" aria-label="Workspace settings">{tabs.map(({path,label,Icon})=><Link key={path} href={path} className={active===path?"selected":""} aria-current={active===path?"page":undefined}><Icon size={18}/>{label}</Link>)}</nav>}
function Section({title,description,icon,children}:{title:string;description?:string;icon:ReactNode;children:ReactNode}) {return <section className="fd-settings-card"><div className="fd-settings-section-head"><div className="fd-settings-icon">{icon}</div><div><h2>{title}</h2>{description&&<p>{description}</p>}</div></div>{children}</section>}
function Loading({error,retry}:{error:boolean;retry:()=>void}) {return <div className="fd-settings-card">{error?<><p>We couldn't load this information.</p><button className="fd-settings-secondary" onClick={retry}>Try again</button></>:<p role="status">Loading your workspace…</p>}</div>}

export function SettingsPage() {
  const [location,navigate]=useLocation();
  const {user,logout}=useAuth();
  const prefs=trpc.workspace.preferences.useQuery();
  const utils=trpc.useUtils();
  const [workspaceName,setWorkspaceName]=useState("");
  const [organizationName,setOrganizationName]=useState("");
  const [sendingPaused,setSendingPaused]=useState(false);
  const security=location==="/settings/security";
  useEffect(()=>{if(prefs.data){setWorkspaceName(prefs.data.workspaceName);setOrganizationName(prefs.data.organizationName);setSendingPaused(prefs.data.sendingPaused)}},[prefs.data]);
  const profile=trpc.workspace.updateProfile.useMutation({onSuccess:data=>{utils.workspace.preferences.setData(undefined,data);toast.success("Workspace profile saved.")},onError:()=>toast.error("Unable to save your workspace profile.")});
  const protection=trpc.workspace.updateSecurity.useMutation({onSuccess:data=>{utils.workspace.preferences.setData(undefined,data);toast.success(data.sendingPaused?"Signature requests paused.":"Signature requests resumed.")},onError:()=>toast.error("Unable to save security preferences.")});
  return <div className="fd-settings-page">
    <Header title={security?"Security preferences":"Workspace settings"} description={security?"Manage access to your account and control outgoing signature requests.":"Make FlowDocs feel like your organization. Manage your workspace and account details."} icon={security?<ShieldCheck size={30}/>:<Settings2 size={30}/>}/>
    <Tabs active={security?"/settings/security":"/settings"}/>
    {!prefs.data?<Loading error={prefs.isError} retry={()=>void prefs.refetch()}/>:<div className="fd-settings-grid">
      <div className="fd-settings-stack">
        {security?<Section title="Outgoing signature requests" description="An extra layer of control over document delivery." icon={<LockKeyhole size={22}/>}>
          <div className="fd-settings-option"><div><strong>Pause signature requests</strong><p>Prevents new sending and resends. Previously delivered signing links remain usable. Drafts and completed documents are unaffected.</p></div><button type="button" role="switch" aria-checked={sendingPaused} aria-label="Pause signature requests" className={"fd-settings-switch "+(sendingPaused?"on":"")} onClick={()=>setSendingPaused(!sendingPaused)}><span/></button></div>
          <div className="fd-settings-footer"><span className={"fd-settings-state "+(prefs.data.sendingPaused?"warning":"good")}>{prefs.data.sendingPaused?"Sending paused":"Sending enabled"}</span><button className="fd-settings-primary" disabled={protection.isPending||sendingPaused===prefs.data.sendingPaused} onClick={()=>protection.mutate({sendingPaused})}>{protection.isPending?"Saving…":"Save security preferences"}</button></div>
        </Section>:<Section title="Workspace profile" description="Your workspace name appears in the sidebar." icon={<Building2 size={22}/>}>
          <form onSubmit={e=>{e.preventDefault();profile.mutate({workspaceName,organizationName})}}><div className="fd-settings-form"><label>Workspace name<input required maxLength={80} value={workspaceName} onChange={e=>setWorkspaceName(e.target.value)} placeholder="Default workspace"/></label><label>Organization name <small>Optional</small><input maxLength={120} value={organizationName} onChange={e=>setOrganizationName(e.target.value)} placeholder="Your business or team"/></label><p className="fd-settings-muted">This changes your workspace display details, not your legal business name or Stripe billing details.</p></div><div className="fd-settings-footer"><span/><button className="fd-settings-primary" disabled={profile.isPending||!workspaceName.trim()||(workspaceName===prefs.data.workspaceName&&organizationName===prefs.data.organizationName)}>{profile.isPending?"Saving…":"Save profile"}</button></div></form>
        </Section>}
        <Section title={security?"Sign-in & session":"Your account"} description="Your sign-in identity is separate from your workspace profile." icon={<UsersRound size={22}/>}>
          <dl className="fd-settings-details"><div><dt>Name</dt><dd>{user?.name||"Not provided"}</dd></div><div><dt>Account email</dt><dd>{user?.email||"Not provided"}</dd></div><div><dt>Sign-in method</dt><dd>{user?.loginMethod==="google"?"Google":user?.loginMethod||"Account sign-in"}</dd></div>{security&&<div><dt>Last sign-in</dt><dd>{user?.lastSignedIn?new Date(user.lastSignedIn).toLocaleString():"Unavailable"}</dd></div>}</dl>
          <div className="fd-settings-footer"><span className="fd-settings-muted">{security?"Sign out of this browser.":"Manage your sign-in details through your identity provider."}</span><button className="fd-settings-secondary" onClick={async()=>{try{await logout();navigate("/")}catch{toast.error("Unable to sign out. Please retry.")}}}><LogOut size={16}/> Sign out</button></div>
        </Section>
      </div>
      <aside className="fd-settings-stack">
        <Section title={security?"Always-on protections":"Workspace shortcuts"} description={security?"These protections are not optional.":"Manage the rest of your workspace."} icon={security?<ShieldCheck size={22}/>:<Settings2 size={22}/>}>
          {security?<ul className="fd-settings-checks"><li><CheckCircle2/>Private document storage</li><li><CheckCircle2/>Recipient-specific signing links</li><li><CheckCircle2/>Required signing consent</li><li><CheckCircle2/>Document activity history</li></ul>:<div className="fd-settings-shortcuts"><Link href="/settings/branding"><Stamp/>Brand & seal center<ChevronRight/></Link><Link href="/settings/security"><ShieldCheck/>Security preferences<ChevronRight/></Link><Link href="/billing"><CreditCard/>Billing and usage<ChevronRight/></Link><Link href="/team"><UsersRound/>Team members<ChevronRight/></Link></div>}
        </Section>
        <Section title="Need assistance?" icon={<LifeBuoy size={22}/>}><p className="fd-settings-muted">Find answers or contact FlowDocs support for help with your account.</p><Link className="fd-settings-link" href="/support">Contact support <ArrowRight size={16}/></Link></Section>
      </aside>
    </div>}
  </div>;
}

function Meter({label,used,limit}:{label:string;used:number;limit:number}) {return <div className="fd-billing-meter"><div><strong>{label}</strong><span>{used} / {limit}</span></div><div className="fd-billing-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit||1} aria-valuenow={Math.min(used,limit||1)}><span style={{width:(limit?Math.min(100,used/limit*100):0)+"%"}}/></div><p>{Math.max(0,limit-used)} remaining this month</p></div>}
export function BillingPage() {
  const status=trpc.subscriptions.status.useQuery(undefined,{retry:false});
  const kai=trpc.kai.available.useQuery(undefined,{retry:false});
  const trial=trpc.subscriptions.trial.useQuery(undefined,{retry:false});
  const owner=trpc.subscriptions.ownerTest.useQuery();
  const portal=trpc.subscriptions.portal.useMutation({onSuccess:({url})=>window.location.assign(url),onError:()=>toast.error("Unable to open secure billing. Please contact support before trying another purchase.")});
  const s=status.data, plan=s?.active&&s.planId?FLOWDOCS_PLANS[s.planId]:null, hasBilling=Boolean(s?.hasBillingAccount||s?.active);
  const reset=monthlyUsageWindow().end.toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric",timeZone:"UTC"});
  const openPortal=()=>portal.mutate();
  return <div className="fd-settings-page">
    <Header title="Billing & usage" description="Your subscription, document allowance, and Kai AI credits in one place." icon={<CreditCard size={30}/>}/>
    <Tabs active="/billing"/>
    {!s?<Loading error={status.isError} retry={()=>void status.refetch()}/>:<><div className="fd-billing-hero">
      <div><div className="fd-billing-tag"><Crown size={17}/> CURRENT PLAN</div><h2>{owner.data?"Owner workspace":plan?.name||(hasBilling?"Subscription needs attention":"Free workspace")}</h2><p>{owner.data?"Owner testing access":plan?plan.description:hasBilling?"Manage your existing subscription and payment details.":"Choose a subscription when you're ready to send agreements."}</p><span className="fd-billing-status">{owner.data||s.active?"● Active":hasBilling?"● Review billing":"● No active subscription"}</span></div>
      <div className="fd-billing-price">{plan&&!owner.data?<><strong>${s.legacy?12:plan.price}</strong><span>/ month</span></>:<strong>{owner.data?"Pilot":"—"}</strong>}{hasBilling?<button className="fd-billing-white" disabled={portal.isPending} onClick={openPortal}>{portal.isPending?"Opening…":"Manage subscription"}<ArrowRight size={16}/></button>:!owner.data?<Link className="fd-billing-white" href="/upgrade">Choose a plan <ArrowRight size={16}/></Link>:null}</div>
    </div><div className="fd-settings-grid">
      <div className="fd-settings-stack">
        <Section title="Monthly allowances" description={"Usage resets "+reset+" (UTC)."} icon={<FileText size={22}/>}>
          {s.usage?<Meter label="Documents sent" used={s.usage.sent} limit={s.usage.limit}/>:<p className="fd-settings-muted">{owner.data?"Owner test access is not subject to a standard sending allowance.":s.active?"Standard sending allowance is not available for this subscription.":trial.data?.eligible?`${trial.data.remaining} of ${trial.data.limit} one-time introductory signature requests remaining (up to two recipients each).`:"An active subscription is required to send signature requests."}</p>}
          {kai.data?<Meter label="Kai AI document & review credits" used={kai.data.used} limit={kai.data.limit}/>:<p className="fd-settings-muted">{kai.isError?"Kai usage unavailable.":"Loading Kai usage…"}</p>}
          <p className="fd-settings-muted">Kai discussions and revisions do not use document credits. A generated agreement or completed review uses one credit. Fair-use limits apply.</p>
          {s.usage&&<div className="fd-settings-option"><span>Recipients per document</span><strong>{s.usage.recipients}</strong></div>}
        </Section>
        <Section title="Available plans" description="Compare monthly allowances. Manage an existing subscription in the secure billing portal." icon={<Sparkles size={22}/>}>
          <div className="fd-billing-plans">{PLAN_LIST.map(p=><article key={p.id} className={plan?.id===p.id?"current":""}><strong>{p.name}</strong>{plan?.id===p.id&&<span className="fd-settings-state good">Current</span>}<div><b>${p.price}</b><small>/mo</small></div><p>{p.documents} documents<br/>{KAI_LIMITS[p.id]} Kai credits<br/>{p.recipients} recipients/document</p>{plan?.id!==p.id&&(hasBilling?<button className="fd-settings-secondary" onClick={openPortal} disabled={portal.isPending}>Manage plan</button>:!owner.data?<Link className="fd-settings-secondary" href={"/upgrade?plan="+p.id}>Choose plan</Link>:null)}</article>)}</div>
        </Section>
      </div>
      <aside className="fd-settings-stack">
        <Section title="Payment & invoices" description="Manage payment details through Stripe." icon={<CreditCard size={22}/>}>
          <div className="fd-settings-shortcuts">{hasBilling?<><button onClick={openPortal} disabled={portal.isPending}><CreditCard/>Payment methods<ChevronRight/></button><button onClick={openPortal} disabled={portal.isPending}><FileText/>Invoice history<ChevronRight/></button><button onClick={openPortal} disabled={portal.isPending}><Settings2/>Change or cancel plan<ChevronRight/></button></>:<p className="fd-settings-muted">No connected billing account. Select a plan to begin.</p>}</div>
          <p className="fd-settings-muted">You’ll be redirected to Stripe to view available controls. FlowDocs does not display full card details.</p>
        </Section>
        <Section title="Billing support" icon={<LifeBuoy size={22}/>}><p className="fd-settings-muted">Questions about charges, receipts, or your subscription?</p><Link className="fd-settings-link" href="/support">Contact support <ArrowRight size={16}/></Link></Section>
      </aside>
    </div></>}
  </div>
}
