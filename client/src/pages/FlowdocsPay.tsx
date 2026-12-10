import {useEffect,useState} from "react";
import {Link,useLocation} from "wouter";
import {ArrowRight,CheckCircle2,CircleAlert,Clock3,CreditCard,FileText,LockKeyhole,Plus,Receipt,RefreshCw,ShieldCheck,Trash2,Wallet} from "lucide-react";
import {trpc} from "@/lib/trpc";
import {money,parseMoney,payItemsSchema,paymentTotal,PAY_RETURN_CACHE_KEY,parsePayReturnContext,paymentReturnState,type PayItem} from "../../../shared/pay";
import {toast} from "sonner";
import {FlowBrand} from "@/components/FlowBrand";
import "./flowdocs-pay.css";

type Row={description:string;quantity:string;price:string};
const blank=():Row=>({description:"",quantity:"1",price:""});
function parseRows(rows:Row[]):PayItem[]|null{
  const items=rows.map(r=>({description:r.description.trim(),quantity:Number(r.quantity),unitAmount:parseMoney(r.price)}));
  const result=payItemsSchema.safeParse(items);return result.success?result.data:null;
}
function Items({rows,onChange,disabled=false}:{rows:Row[];onChange:(r:Row[])=>void;disabled?:boolean}){
  const set=(i:number,key:keyof Row,value:string)=>onChange(rows.map((r,n)=>i===n?{...r,[key]:value}:r));
  const parsed=parseRows(rows);
  return <div className="fd-pay-items">
    <div className="fd-pay-item-label"><span>Item / description</span><span>Qty</span><span>Unit price ($)</span><span/></div>
    {rows.map((r,i)=><div className="fd-pay-item-row" key={i}><input aria-label={"Item "+(i+1)+" description"} value={r.description} maxLength={150} placeholder="e.g. Website development" disabled={disabled} onChange={e=>set(i,"description",e.target.value)}/><input aria-label={"Item "+(i+1)+" quantity"} type="number" min={1} max={10000} value={r.quantity} disabled={disabled} onChange={e=>set(i,"quantity",e.target.value)}/><input aria-label={"Item "+(i+1)+" unit price in dollars"} inputMode="decimal" value={r.price} placeholder="0.00" disabled={disabled} onChange={e=>set(i,"price",e.target.value)}/><button type="button" aria-label={"Remove item "+(i+1)} disabled={disabled||rows.length<2} onClick={()=>onChange(rows.filter((_,n)=>n!==i))}><Trash2 size={16}/></button></div>)}
    <button type="button" className="fd-pay-secondary fd-pay-add" disabled={disabled||rows.length>=30} onClick={()=>onChange([...rows,blank()])}><Plus size={15}/> Add line item</button>
    <div className="fd-pay-total"><span>Total · USD</span><strong>{parsed?money(paymentTotal(parsed)):"—"}</strong></div>
  </div>;
}
function Status({enabled,status}:{enabled:boolean;status:string}){const label=!enabled?"Quote only":({unpaid:"Unpaid",processing:"Processing",paid:"Paid",failed:"Failed",partially_refunded:"Partially refunded",refunded:"Refunded",disputed:"Disputed"} as Record<string,string>)[status]??"Review";return <span className={"fd-pay-badge "+(enabled&&status==="paid"?"good":status==="disputed"?"warning":"")}>{label}</span>}
function MerchantCard(){
  const merchant=trpc.pay.merchant.useQuery(undefined,{retry:false});
  const onboarding=trpc.pay.onboarding.useMutation({onSuccess:({url})=>window.location.assign(url),onError:()=>toast.error("Unable to open Stripe sandbox onboarding. Check setup before retrying.")});
  return <section className="fd-pay-card"><div className="fd-pay-section-title"><CreditCard size={23}/><div><h2>Merchant account</h2><p>Your business, your Stripe account.</p></div></div>
    {merchant.isPending?<p>Checking merchant setup…</p>:merchant.isError?<p>Merchant status unavailable.</p>:<><span className={"fd-pay-badge "+(merchant.data?.ready?"good":"warning")}>{merchant.data?.ready?"Sandbox merchant ready":merchant.data?.allowed?"Onboarding required":"Collection disabled"}</span><p>{merchant.data?.allowed?"Stripe handles test merchant onboarding. No real money moves in this pilot.":"Create and save proposals today. Payment collection is not available until the separate Stripe sandbox is configured and this workspace is authorized."}</p>{merchant.data?.allowed&&<button className="fd-pay-primary" disabled={onboarding.isPending} onClick={()=>onboarding.mutate()}>{onboarding.isPending?"Opening Stripe…":merchant.data.connected?"Review merchant onboarding":"Set up test merchant"} <ArrowRight size={16}/></button>}</>}
    <p className="fd-pay-note"><ShieldCheck size={15}/> Payment processing is separate from your FlowDocs subscription.</p>
  </section>;
}
export default function FlowdocsPay(){
  const [,navigate]=useLocation();const utils=trpc.useUtils();
  const list=trpc.pay.list.useQuery(undefined,{retry:false});
  const [title,setTitle]=useState(""),[name,setName]=useState(""),[email,setEmail]=useState(""),[notes,setNotes]=useState(""),[rows,setRows]=useState<Row[]>([blank()]);
  const parsed=parseRows(rows);
  const create=trpc.pay.createProposal.useMutation({onSuccess:({id})=>{void utils.pay.list.invalidate();void utils.documents.list.invalidate();toast.success("Itemized proposal and PDF created.");navigate("/documents/"+id)},onError:e=>toast.error(e.message)});
  return <div className="fd-pay-page"><header className="fd-pay-hero"><div><span>FLOWDOCS PAY · SANDBOX PILOT</span><h1>Send. Sign. Get paid.</h1><p>Create polished, itemized proposals and track agreement and payment status separately.</p></div><div className="fd-pay-hero-icon"><Wallet size={40}/></div></header>
    <div className="fd-pay-banner"><LockKeyhole size={21}/><div><strong>Test-mode safeguards</strong><p>Real payment collection is disabled. Proposals are saved normally; checkout requires a configured, authorized sandbox merchant. No live Stripe subscriptions or customer funds are involved.</p></div></div>
    <div className="fd-pay-grid"><section className="fd-pay-card"><div className="fd-pay-section-title"><FileText size={23}/><div><h2>Build a proposal</h2><p>Generate a document with itemized pricing.</p></div></div>
      <form className="fd-pay-form" onSubmit={e=>{e.preventDefault();if(parsed)create.mutate({title,payerName:name,payerEmail:email,notes,items:parsed})}}>
        <label>Proposal title<input required maxLength={180} placeholder="Website service proposal" value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <div className="fd-pay-fields"><label>Customer name<input required maxLength={180} placeholder="Customer or company" value={name} onChange={e=>setName(e.target.value)}/></label><label>Customer email<input required type="email" maxLength={320} placeholder="customer@example.com" value={email} onChange={e=>setEmail(e.target.value)}/></label></div>
        <Items rows={rows} onChange={setRows} disabled={create.isPending}/>
        <label>Scope & payment terms<textarea maxLength={12000} rows={5} placeholder="Describe deliverables, due date and terms. Review legal and tax obligations before sending." value={notes} onChange={e=>setNotes(e.target.value)}/></label>
        <p className="fd-pay-note">One-time USD quote. Include a deposit as the amount due now if appropriate. Recurring billing is not enabled. The PDF price must match any payment requested.</p>
        <button className="fd-pay-primary" disabled={!parsed||!title.trim()||!name.trim()||!email.trim()||create.isPending}>{create.isPending?"Creating…":"Create proposal draft"} <ArrowRight size={16}/></button>
      </form>
    </section><aside className="fd-pay-stack"><MerchantCard/><section className="fd-pay-card"><div className="fd-pay-section-title"><Receipt size={23}/><div><h2>Agreement workflow</h2><p>One clear record from proposal to payment.</p></div></div><ol className="fd-pay-steps"><li>Build the itemized proposal.</li><li>Review the PDF and prepare signature fields.</li><li>Once the pilot is configured, enable the separate payment request and send for signature.</li><li>Checkout is offered only after all required signatures are complete.</li><li>Stripe confirms payment through a verified event.</li></ol></section></aside></div>
    <section className="fd-pay-card"><div className="fd-pay-section-title"><Receipt size={23}/><div><h2>Proposals & payments</h2><p>Document and payment statuses are tracked separately.</p></div></div>{list.isPending?<p>Loading records…</p>:list.isError?<p>Records unavailable. <button className="fd-pay-secondary" onClick={()=>list.refetch()}>Retry</button></p>:!list.data?.length?<div className="fd-pay-empty"><Receipt size={30}/><strong>No proposals yet</strong><p>Create your first itemized proposal above.</p></div>:<div className="fd-pay-records">{list.data.map(r=><Link href={"/documents/"+r.id} key={r.id} className="fd-pay-record"><div><strong>{r.title}</strong><small>{r.payerEmail}</small></div><span className="fd-pay-badge">{r.documentStatus}</span><Status enabled={r.enabled} status={r.status}/><strong>{money(r.amount)}</strong><ArrowRight size={16}/></Link>)}</div>}</section>
  </div>;
}

export function DocumentPaymentTerms({id,documentStatus}:{id:number;documentStatus:string}){
  const detail=trpc.pay.detail.useQuery({id},{retry:false});
  const merchant=trpc.pay.merchant.useQuery(undefined,{retry:false,enabled:documentStatus==="draft"});
  const save=trpc.pay.saveTerms.useMutation(),enable=trpc.pay.enable.useMutation(),utils=trpc.useUtils();
  const [email,setEmail]=useState(""),[rows,setRows]=useState<Row[]>([blank()]),[editing,setEditing]=useState(false),[reviewed,setReviewed]=useState(false);
  useEffect(()=>{if(detail.data){setEmail(detail.data.payerEmail);setRows(detail.data.items.map(i=>({description:i.description,quantity:String(i.quantity),price:(i.unitAmount/100).toFixed(2)})))}},[detail.data]);
  const parsed=parseRows(rows);
  async function savePayment(){if(!parsed)return;try{await save.mutateAsync({id,payerEmail:email,items:parsed});setEditing(false);setReviewed(false);void utils.pay.detail.invalidate({id});void utils.pay.list.invalidate();toast.success("Quote terms saved. Collection remains disabled.")}catch(e){toast.error(e instanceof Error?e.message:"Unable to save payment terms")}}
  async function toggle(){try{await enable.mutateAsync({id,enabled:!detail.data?.enabled});setReviewed(false);void utils.pay.detail.invalidate({id});void utils.pay.list.invalidate();toast.success("Payment collection preference saved.")}catch(e){toast.error(e instanceof Error?e.message:"Unable to change collection")}}
  if(detail.isPending||detail.isError||(!detail.data&&documentStatus!=="draft"))return null;
  return <section className="fd-pay-card fd-pay-document"><div className="fd-pay-section-title"><Wallet size={21}/><div><h2>Payment terms</h2><p>Separate from the agreement signature.</p></div></div>
    {detail.data&&<><Status enabled={detail.data.enabled} status={detail.data.status}/><div className="fd-pay-total"><span>Amount</span><strong>{money(detail.data.amount)}</strong></div><p className="fd-pay-note">Payer: {detail.data.payerEmail}</p></>}
    {documentStatus==="draft"&&<>{editing?<form className="fd-pay-form" onSubmit={e=>{e.preventDefault();void savePayment()}}><label>Payer email (must be a signer)<input required type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><Items rows={rows} onChange={setRows} disabled={save.isPending}/><p className="fd-pay-note">Changing these terms does not modify the signed document's PDF. Review the PDF so the amounts agree.</p><button className="fd-pay-primary" disabled={!parsed||save.isPending}>Save quote terms</button><button type="button" className="fd-pay-secondary" onClick={()=>setEditing(false)}>Cancel</button></form>:<button className="fd-pay-secondary" onClick={()=>{setEditing(true);setReviewed(false)}}>{detail.data?"Edit quote terms":"Add payment terms"}</button>}
    {detail.data&&!editing&&<>{merchant.data?.ready?<><label className="fd-pay-check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I reviewed the PDF and the payer, and the amount matches the agreement.</label><button className="fd-pay-primary" disabled={!detail.data.enabled&&!reviewed||enable.isPending} onClick={()=>void toggle()}>{detail.data.enabled?"Disable test collection":"Enable sandbox collection"}</button></>:<p className="fd-pay-note">Payment collection is disabled until sandbox merchant setup is complete. <Link href="/pay">Open FlowDocs Pay</Link>.</p>}</>}</>}
  </section>;
}

export function SignerPayment({token,signed}:{token:string;signed:boolean}){
  const status=trpc.pay.signerStatus.useQuery({token},{enabled:!!token,retry:false,refetchInterval:15000});
  const checkout=trpc.pay.checkout.useMutation({onSuccess:({url,sessionId})=>{
    try{sessionStorage.setItem(PAY_RETURN_CACHE_KEY,JSON.stringify({token,sessionId,createdAt:Date.now()}))}catch{/* Storage can be disabled; original signing link remains the fallback. */}
    window.location.assign(url);
  },onError:e=>toast.error(e.message)});
  if(!status.data)return null;
  const p=status.data;
  return <section className="fd-pay-card fd-pay-signer"><div className="fd-pay-section-title"><CreditCard size={22}/><div><h2>Payment request</h2><p>Sandbox only · no real money</p></div></div><Status enabled={true} status={p.status}/>{p.items.map((i,n)=><div className="fd-pay-signer-line" key={n}><span>{i.description} × {i.quantity}</span><strong>{money(i.unitAmount*i.quantity)}</strong></div>)}<div className="fd-pay-total"><span>Total</span><strong>{money(p.amount)}</strong></div>{p.status==="paid"?<p><CheckCircle2 size={17}/> Test payment confirmed by Stripe.</p>:p.status==="processing"?<p>Payment verification is pending. Do not pay again.</p>:!signed||!p.available?<p>Checkout becomes available after signing is complete and the test merchant is ready.</p>:["unpaid","failed"].includes(p.status)?<button className="fd-pay-primary" disabled={checkout.isPending} onClick={()=>checkout.mutate({token})}>{checkout.isPending?"Opening checkout…":"Open secure test checkout"} <ArrowRight size={16}/></button>:<p>Contact the sender if you have a question about this payment.</p>}</section>;
}
export function PaymentReturn(){
  const [startedAt]=useState(()=>Date.now());
  const [result]=useState(()=>new URLSearchParams(window.location.search).get("result"));
  const [context]=useState(()=>{
    try{return parsePayReturnContext(sessionStorage.getItem(PAY_RETURN_CACHE_KEY),result,new URLSearchParams(window.location.search).get("session_id"))}catch{return null}
  });
  const status=trpc.pay.signerStatus.useQuery({token:context?.token??""},{enabled:!!context,retry:false,refetchInterval:query=>{
    const p=query.state.data;
    return context&&result==="submitted"&&Date.now()-startedAt<60000&&(!p||p.status==="unpaid"||p.status==="processing")?3000:false;
  }});
  const payment=!status.isError?status.data:undefined;
  const state=paymentReturnState(payment?.status,result);
  const confirmed=state==="confirmed";
  const title=confirmed?"Thank you! Payment confirmed.":state==="cancelled"?"You're back from checkout.":state==="failed"?"Your payment wasn't completed.":state==="review"?"Payment status updated.":"Thank you! Let's check your payment.";
  const body=confirmed?"Your test payment has been verified by Stripe. Your signed agreement is available whenever you need it.":state==="cancelled"?"You left the checkout page. Check your agreement for the latest payment status before trying again.":state==="failed"?"Stripe reported that the payment was unsuccessful. Open your agreement to review the next steps.":state==="review"?"The payment record has changed. Review the agreement or contact the sender if you have questions.":"We’re waiting for Stripe’s confirmation. If you already submitted your payment, there’s no need to pay again.";
  const Icon=confirmed?CheckCircle2:state==="pending"?Clock3:state==="failed"||state==="review"?CircleAlert:CreditCard;
  return <main className="fd-pay-return"><header className="fd-pay-return-header"><FlowBrand/><span><ShieldCheck size={16}/> Secure payment</span></header><section className="fd-pay-return-card" aria-labelledby="fd-pay-return-title">
    <div className={"fd-pay-return-icon "+state}><Icon size={34} strokeWidth={2}/></div>
    <span className="fd-pay-return-kicker">FLOWDOCS PAY · SANDBOX</span>
    <h1 id="fd-pay-return-title">{title}</h1><p className="fd-pay-return-copy" role="status">{body}</p>
    {payment&&<div className="fd-pay-return-summary"><div><span>Agreement payment</span><strong>{money(payment.amount)}</strong></div><Status enabled={payment.enabled} status={payment.status}/></div>}
    {!confirmed&&state==="pending"&&<div className="fd-pay-return-info"><Clock3 size={19}/><div><strong>{context?"Verification in progress":"Check the latest status"}</strong><p>{context?"This page checks for confirmation automatically for a short time. You can also refresh the status below.":"Open the original signing link from your email to check your verified payment status. This page cannot confirm a payment by itself."}</p></div></div>}
    {state==="cancelled"&&!context&&<p className="fd-pay-return-copy">Open the original signing link from your email to revisit your agreement.</p>}
    <div className="fd-pay-return-actions">{context?<Link href={"/sign/"+encodeURIComponent(context.token)} className="fd-pay-return-primary"><FileText size={18}/> View your agreement <ArrowRight size={17}/></Link>:<Link href="/" className="fd-pay-return-primary">Visit FlowDocs <ArrowRight size={17}/></Link>}
    {context&&!confirmed&&<button className="fd-pay-return-secondary" type="button" disabled={status.isFetching} onClick={()=>void status.refetch()}><RefreshCw size={16} className={status.isFetching?"fd-pay-return-spin":""}/>{status.isFetching?"Checking…":"Refresh payment status"}</button>}</div>
    <p className="fd-pay-return-foot"><LockKeyhole size={15}/> Test mode. No real money was charged by this sandbox checkout.</p>
  </section><footer className="fd-pay-return-footer">Powered by FlowDocs <span>·</span> <Link href="/support">Need help?</Link></footer></main>;
}
