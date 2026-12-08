import { useEffect, useState, type FormEvent } from "react";
import { FlowMark } from "@/components/FlowdocsShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const [options, setOptions] = useState({ google: false, owner: false });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState(false);
  const rawReturn = new URLSearchParams(window.location.search).get("return") || "/dashboard";
  const returnPath = rawReturn.startsWith("/") && !rawReturn.startsWith("//") && !rawReturn.includes("\\") ? rawReturn : "/dashboard";
  useEffect(() => { fetch("/api/auth/options").then(r => r.json()).then(setOptions).catch(() => setError("Unable to load sign-in options.")); }, []);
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
  return <div className="auth-gate"><FlowMark/><div className="auth-gate-card">
    <span className="eyebrow">FLOWDOCS WORKSPACE</span><h1>Sign in to FlowDocs.</h1>
    <p>Access your document workspace.</p>
    {options.google && <Button className="flow-button flow-button-dark full-width" onClick={() => window.location.assign("/api/auth/google/start?return="+encodeURIComponent(returnPath))}>Continue with Google</Button>}
    {options.owner && <form onSubmit={submit} style={{display:"grid",gap:12,textAlign:"left",marginTop:20}}>
      <label>Owner email<Input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label>
      <label>Password<Input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={12} autoComplete={setup?"new-password":"current-password"}/></label>
      {setup && <label>Owner invitation code<Input type="password" value={invite} onChange={e=>setInvite(e.target.value)} required autoComplete="off"/></label>}
      {error && <p role="alert">{error}</p>}<Button className="flow-button flow-button-dark full-width" disabled={busy} type="submit">{busy ? "Signing in…" : setup ? "Set up owner account" : "Sign in"}</Button>
      <button type="button" className="text-link" onClick={()=>{setSetup(!setup);setError("");}}>{setup?"Already set up? Sign in":"First time? Set up owner account"}</button>
    </form>}
    {!options.google && !options.owner && <p>Public signup is not yet available.</p>}
    <a className="text-link" href="/">Return to website</a>
  </div></div>;
}
