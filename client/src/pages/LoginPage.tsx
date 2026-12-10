import { useEffect, useState, type FormEvent } from "react";
import { HomeBrand } from "./LandingPage";
import { ArrowLeft, ArrowRight, CheckCircle2, FileText, LockKeyhole, PenLine, Sparkles, Eye, EyeOff } from "lucide-react";
import "./login-redesign.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const [options, setOptions] = useState({ google: false, owner: false });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invite, setInvite] = useState("");
  const [error, setError] = useState(() => {
    const reason = new URLSearchParams(window.location.search).get("auth_error");
    if (reason === "expired") return "Your sign-in session expired or was interrupted. Please select Continue with Google to try again.";
    if (reason === "cancelled") return "Sign-in was cancelled. You can try again whenever you’re ready.";
    if (reason === "unavailable") return "We couldn’t complete your Google sign-in. Please try again in a moment.";
    return "";
  });
  const [googleBusy, setGoogleBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const rawReturn = new URLSearchParams(window.location.search).get("return") || "/dashboard";
  const returnPath = rawReturn.startsWith("/") && !rawReturn.startsWith("//") && !rawReturn.includes("\\") ? rawReturn : "/dashboard";
  useEffect(() => { fetch("/api/auth/options").then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(setOptions).catch(() => setError("Unable to load sign-in options.")).finally(()=>setLoading(false)); }, []);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/owner", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ email, password, ...(setup ? { invite } : {}) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Sign-in failed");
      window.location.assign(returnPath);
    } catch (err) { setError(err instanceof Error ? err.message : "Sign-in failed"); }
    finally { setBusy(false); }
  }
  return <div className="fd-home fd-login">
    <main className="fd-login-layout">
      <section className="fd-login-form-panel">
        <a href="/" className="fd-login-logo" aria-label="FlowDocs homepage"><HomeBrand/></a>
        <div className="fd-login-content">
          <a href="/" className="fd-login-back"><ArrowLeft size={15}/> Back to website</a>
          <span className="fd-kicker"><span/> YOUR DOCUMENT WORKSPACE</span>
          <h1>{setup ? "Let’s get set up." : "Welcome back."}</h1>
          <p className="fd-login-intro">{setup ? "Complete your invitation to activate the owner account." : "Sign in and keep your business moving."}</p>
          {loading && <p role="status" className="fd-login-notice">Checking sign-in options…</p>}
          {options.google && !setup && <button type="button" className="fd-login-google" disabled={googleBusy} onClick={() => { setGoogleBusy(true); setError(""); window.location.assign("/api/auth/google/start?return="+encodeURIComponent(returnPath)); }}><span className="fd-google-mark" aria-hidden="true">G</span> {googleBusy ? "Connecting…" : "Continue with Google"} <ArrowRight size={17}/></button>}
          {options.google && options.owner && !setup && <div className="fd-login-or"><span/>or sign in as owner<span/></div>}
          {options.owner && <form onSubmit={submit} className="fd-login-form">
            <label htmlFor="owner-email">Owner email</label><Input id="owner-email" type="email" placeholder="you@company.com" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/>
            <label htmlFor="owner-password">Password</label><div className="fd-login-password"><Input id="owner-password" type={showPassword?"text":"password"} placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={12} autoComplete={setup?"new-password":"current-password"}/><button type="button" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
            {setup && <><label htmlFor="owner-invite">Owner invitation code</label><Input id="owner-invite" type="password" value={invite} onChange={e=>setInvite(e.target.value)} required autoComplete="off"/></>}
            <Button className="fd-cta fd-cta-primary fd-login-submit" disabled={busy} type="submit">{busy ? "Please wait…" : setup ? "Set up owner account" : "Sign in"} <ArrowRight size={18}/></Button>
            <button type="button" className="fd-login-setup" onClick={()=>{setSetup(!setup);setError("");}}>{setup?"Already set up? Sign in":"First time? Set up owner account"}</button>
          </form>}
          {error && <p role="alert" className="fd-login-error">{error}</p>}
          {!loading&&!options.google&&!options.owner&&!error&&<p className="fd-login-notice">Public signup is not yet available.</p>}
          <div className="fd-login-trust"><LockKeyhole size={15}/> Your workspace, protected by sign-in.</div>
        </div>
        <footer className="fd-login-footer"><span>© {new Date().getFullYear()} FlowDocs</span><div><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/support">Support</a></div></footer>
      </section>
      <aside className="fd-login-showcase">
        <div className="fd-login-showcase-copy"><span className="fd-login-pill"><Sparkles size={15}/> A smarter way to work</span><h2>Less paperwork.<br/>More business.</h2><p>Prepare, sign and manage agreements in one beautifully simple workspace.</p></div>
        <div className="fd-login-preview" aria-label="Illustration of a completed sample agreement"><div className="fd-login-preview-head"><span><FileText size={21}/> Service agreement</span><span className="fd-login-complete"><CheckCircle2 size={14}/> Completed</span></div><div className="fd-login-paper"><span>AGREEMENT · SAMPLE</span><h3>Service Agreement</h3><div className="fd-login-lines"><i/><i/><i/><i/></div><div className="fd-login-signature"><PenLine size={20}/><svg viewBox="0 0 180 45" aria-hidden="true"><path d="M5 32 Q22 40 30 10 T24 30 Q15 49 49 28 T60 29 Q67 10 73 26 T86 32 Q100 4 102 27 T117 29 Q130 8 132 25 T170 23 M24 39 Q90 33 163 38" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg><CheckCircle2 size={18}/></div></div><div className="fd-login-preview-foot"><span><CheckCircle2 size={17}/> All signatures collected</span><span>2 of 2 signed</span></div></div>
        <div className="fd-login-showcase-bottom"><span><LockKeyhole size={16}/> Private document storage</span><span><Sparkles size={16}/> Powered by Kai AI</span></div>
      </aside>
    </main>
  </div>;
}
