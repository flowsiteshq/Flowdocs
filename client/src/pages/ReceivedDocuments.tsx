import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Download, FileText, Inbox, LockKeyhole, Mail, PenLine, Printer, ShieldCheck, X } from "lucide-react";
import { FlowBrand } from "@/components/FlowBrand";
import "./received-documents.css";

const accountUrl="/login?return="+encodeURIComponent("/documents/received");
export function SignatureInvitation({completed=false}:{completed?:boolean}){
  return <aside className="fd-sign-invite"><span className="fd-invite-icon"><PenLine size={20}/></span><div><strong>{completed?"Make your next agreement effortless.":"Want more signature styles?"}</strong><p>Explore 25 signature styles and advanced drawing tools in the free FlowDocs Signature Studio.</p><a href="/login?return=%2Fsignature-studio" target="_blank" rel="noopener noreferrer">Create a free account or sign in <ArrowRight size={14}/></a><small>{completed?"Keep your signed agreements in one secure place.":"Optional — you can finish signing without an account."}</small></div></aside>
}

function CompletionAccount(){
  const [google,setGoogle]=useState(false);
  useEffect(()=>{let active=true;fetch("/api/auth/options",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{if(active)setGoogle(data?.google===true)}).catch(()=>{});return()=>{active=false};},[]);
  return <aside className="fd-sign-invite" style={{display:"grid",gap:12,padding:24,alignContent:"center",margin:0}}><span className="fd-invite-icon"><PenLine size={20}/></span><h2 style={{fontSize:24,fontWeight:750,lineHeight:1.2}}>Make your paperwork flow.</h2><p>Keep your signed agreements together and explore the FlowDocs Signature Studio.</p>{google&&<a className="fd-receipt-secondary" style={{fontSize:14,display:"flex"}} href={"/api/auth/google/start?return="+encodeURIComponent("/documents/received")}>Continue with Google <ArrowRight size={16}/></a>}<a className="fd-receipt-secondary" style={{display:"flex"}} href={accountUrl}>Sign in or create an account <ArrowRight size={16}/></a><small>Optional. You can receive and retrieve signed agreements without registering. Use your original signing email to find your documents.</small></aside>;
}
export function SigningCompletion({complete,download,children}:{complete:boolean;download:string|null;children?:React.ReactNode}){
  const [printPreview,setPrintPreview]=useState(false);
  return <div className="fd-receipt-screen"><header className="fd-receipt-header"><FlowBrand/><span><ShieldCheck size={15}/> Secure signing</span></header><main className="fd-receipt-card fd-completion-layout"><section><div className="fd-receipt-check"><CheckCircle2 size={34}/></div><span className="fd-receipt-kicker">{complete?"ALL SIGNATURES COLLECTED":"SIGNATURE RECORDED"}</span><h1>{complete?"All signed. You’re all set!":"Thank you for signing!"}</h1><p>{complete?"Everyone has completed the agreement. Your signed copy is ready.":"Your signature is recorded securely. Once everyone has signed, we’ll email a link to the completed PDF."}</p>{children}{complete&&<div className="fd-receipt-actions">{download?<a className="fd-receipt-primary" href={download}><Download size={18}/> Download signed PDF</a>:<p className="fd-receipt-notice">The temporary download window has expired. You can still retrieve the agreement for free.</p>}{download&&<button className="fd-receipt-secondary" type="button" onClick={()=>setPrintPreview(true)}><Printer size={18}/> Print document</button>}<a className="fd-receipt-secondary" href="/received"><Inbox size={18}/> Find my signed agreements</a><small>{download?"Your download link is available for 72 hours after completion. ":""}Your saved agreement does not expire after 72 hours.</small></div>}</section><CompletionAccount/>{printPreview&&download&&<section className="fd-received-preview" style={{gridColumn:"1 / -1"}}><div><strong>Print your signed PDF using the PDF viewer’s print control</strong><button type="button" aria-label="Close print preview" onClick={()=>setPrintPreview(false)}><X size={20}/></button></div><iframe title="Signed document print preview" src={download} referrerPolicy="no-referrer"/><a href={download} target="_blank" rel="noopener noreferrer" className="fd-receipt-secondary">Open signed PDF in a new tab</a></section>}</main></div>
}

export function CompletionDownloadPage({token}:{token:string}){
  const [state,setState]=useState<"loading"|"ready"|"expired"|"unavailable">("loading");
  const [title,setTitle]=useState("");
  useEffect(()=>{let active=true;fetch("/api/completed/"+encodeURIComponent(token),{cache:"no-store",referrerPolicy:"no-referrer"}).then(async r=>{
    if(!active)return;if(r.status===410||r.status===404){setState("expired");return}if(!r.ok){setState("unavailable");return}
    const data=await r.json();if(active){setTitle(data.title);setState(data.available?"ready":"expired")}
  }).catch(()=>{if(active)setState("unavailable")});return()=>{active=false}},[token]);
  if(state==="loading")return <div className="workflow-empty" role="status">Opening your completed agreement…</div>;
  if(state==="ready")return <SigningCompletion complete download={"/api/completed/"+encodeURIComponent(token)+"/pdf"}><p className="fd-receipt-title"><FileText size={16}/> {title}</p></SigningCompletion>;
  return <div className="fd-receipt-screen"><header className="fd-receipt-header"><FlowBrand/></header><main className="fd-receipt-card"><div className="fd-receipt-check"><LockKeyhole size={30}/></div><h1>{state==="expired"?"Your download link has expired":"We couldn’t open this link"}</h1><p>Signed agreements remain available through your verified signing email. Retrieve your copy securely without purchasing a plan.</p><a className="fd-receipt-primary" href="/received"><Inbox size={18}/> Retrieve my agreement</a></main></div>
}

type ReceivedDoc={id:number;title:string;completedAt:string;pageCount:number};
type ReceivedData={email:string;documents:ReceivedDoc[]};
export default function ReceivedDocumentsPage({workspace=false}:{workspace?:boolean}){
  const [verification,setVerification]=useState(()=>new URLSearchParams(window.location.hash.slice(1)).get("verify")||"");
  const [mode,setMode]=useState<"account"|"guest">(()=>window.location.hash.includes("verify=")?"guest":"account");
  const [data,setData]=useState<ReceivedData|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [email,setEmail]=useState("");
  const [sent,setSent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState<ReceivedDoc|null>(null);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;setData(null);setPreview(null);setError("");setLoading(true);
    fetch("/api/received/list?mode="+mode,{cache:"no-store"}).then(async r=>{
      if(!active)return;if(r.status===401){if(mode==="account"&&!workspace)setMode("guest");return}if(!r.ok)throw Error("Received documents could not be loaded.");
      const result=await r.json();if(active)setData(result);
    }).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false}
  },[mode,revision,workspace]);
  const submit=async(e:FormEvent)=>{
    e.preventDefault();setBusy(true);setError("");
    try{
      const response=await fetch("/api/received/request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})});
      if(!response.ok)throw Error((await response.json()).error||"Unable to request verification.");
      setSent(true);
    }catch(e){setError(e instanceof Error?e.message:"Unable to send your link.")}finally{setBusy(false)}
  };
  const verify=async()=>{
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/received/verify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:verification})});
      if(!response.ok)throw Error((await response.json()).error||"Verification failed.");
      // Remove the capability from the address bar after exchange; the read-only session is HTTP-only.
      history.replaceState(null,"",window.location.pathname+window.location.search);
      setVerification("");setMode("guest");setRevision(v=>v+1);
    }catch(e){setError(e instanceof Error?e.message:"Verification failed.");setVerification("");history.replaceState(null,"",window.location.pathname+window.location.search)}
    finally{setBusy(false)}
  };
  const endGuest=async()=>{try{await fetch("/api/received/end",{method:"POST"});}finally{setSent(false);setData(null);setRevision(v=>v+1)}};
  const pdf=(id:number,download=false)=>"/api/received/"+id+"/pdf?mode="+mode+(download?"&download=1":"");
  const form=<div className="fd-received-auth"><div className="fd-receipt-check"><LockKeyhole size={27}/></div><h2>Verify your signing email</h2><p>Enter the exact email address used to sign. We’ll send a private verification link if it matches completed agreements. You don’t need a paid plan.</p>{sent?<div role="status" className="fd-receipt-notice"><Mail size={18}/> If signed agreements match that email, a verification link is on its way. Check your inbox and spam. The link expires in 15 minutes.</div>:<form onSubmit={submit}><label htmlFor="received-email">Email address</label><input id="received-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={320} placeholder="you@example.com" autoComplete="email"/><button className="fd-receipt-primary" disabled={busy} type="submit">{busy?"Requesting…":"Send verification link"} <ArrowRight size={16}/></button></form>}{sent&&<button className="fd-received-text" onClick={()=>setSent(false)}>Use a different email</button>}<a href={accountUrl}>Already have an account? Sign in with the same verified email.</a></div>;
  return <div className={workspace?"fd-received-workspace":"fd-receipt-screen"}>{!workspace&&<header className="fd-receipt-header"><a href="/"><FlowBrand/></a><a href={accountUrl}>Sign in</a></header>}<main className="fd-received-main"><span className="fd-receipt-kicker">PRIVATE DOCUMENT LIBRARY</span><h1>Received &amp; signed documents</h1><p>Find completed agreements you signed. Your original signing email is the key to your private copies.</p>{error&&<p className="fd-receipt-error" role="alert">{error}</p>}
  {verification?<div className="fd-received-auth"><h2>Confirm your private access</h2><p>Continue to open your completed agreements. This verification link can be used once.</p><button className="fd-receipt-primary" disabled={busy} onClick={verify}>{busy?"Verifying…":"Verify and open agreements"}</button></div>:loading?<p role="status">Opening your private document library…</p>:data?<><div className="fd-received-identity"><ShieldCheck size={18}/><div><strong>{data.email}</strong><small>{mode==="guest"?"Verified email · temporary read-only access":"Verified account · automatically saved agreements"}</small></div>{mode==="guest"?<button className="fd-received-text" onClick={endGuest}>End private access</button>:<a href="/received" className="fd-received-text">Open recovery page</a>}</div>{data.documents.length?<div className="fd-received-list">{data.documents.map(doc=><article key={doc.id} className="fd-received-row"><span className="fd-received-icon"><FileText size={24}/></span><div><strong>{doc.title}</strong><p>Completed {new Date(doc.completedAt).toLocaleDateString()} · {doc.pageCount} original {doc.pageCount===1?"page":"pages"} · signed copy includes audit record</p></div><button className="fd-receipt-secondary" onClick={()=>setPreview(doc)}>View PDF</button><a className="fd-received-download" href={pdf(doc.id,true)} aria-label={"Download "+doc.title}><Download size={19}/></a></article>)}</div>:<div className="fd-received-auth"><Inbox size={30}/><h2>No completed received documents yet</h2><p>Documents will appear automatically when all recipients have signed and the final signed PDF is ready.</p></div>}{mode==="account"&&!workspace&&<button className="fd-received-text" onClick={()=>setMode("guest")}>Verify a different signing email instead</button>}</>:form}
  {preview&&<section className="fd-received-preview"><div><strong>{preview.title}</strong><button aria-label="Close PDF preview" onClick={()=>setPreview(null)}><X size={20}/></button></div><iframe title={"Signed PDF: "+preview.title} src={pdf(preview.id)} referrerPolicy="no-referrer"/><a href={pdf(preview.id,true)} className="fd-receipt-primary"><Download size={17}/> Download signed PDF</a></section>}
  {!workspace&&<SignatureInvitation completed/>}</main></div>
}
