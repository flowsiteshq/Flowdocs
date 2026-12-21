import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Link } from "wouter";
const field="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";
const button="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const panel="rounded-xl border border-border bg-card p-5";
const date=(v:Date|null|undefined)=>v?new Date(v).toLocaleDateString():"—";
export function FeedbackPage(){
 const [category,setCategory]=useState<"bug"|"feature"|"general">("general");
 const [rating,setRating]=useState(5);
 const [message,setMessage]=useState("");
 const submit=trpc.feedback.submit.useMutation({onSuccess:()=>{setMessage("");toast.success("Feedback submitted. Thank you!");},onError:e=>toast.error(e.message)});
 return <main className="mx-auto max-w-2xl p-6"><h1 className="text-3xl font-semibold">Help us improve FlowDocs</h1><p className="my-4 text-muted-foreground">Send feedback directly to our team.</p><form className={panel+" space-y-4"} onSubmit={e=>{e.preventDefault();submit.mutate({category,rating,message})}}><label className="block">Category<select className={field} value={category} onChange={e=>setCategory(e.target.value as typeof category)}><option value="general">General feedback</option><option value="bug">Bug report</option><option value="feature">Feature request</option></select></label><label className="block">Rating<select className={field} value={rating} onChange={e=>setRating(Number(e.target.value))}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label><label className="block">Your feedback<textarea className={field} rows={6} minLength={5} maxLength={4000} required value={message} onChange={e=>setMessage(e.target.value)}/></label><button className={button} disabled={submit.isPending}>Submit feedback</button></form></main>;
}
export default function AdminCenter(){
 const {user,loading}=useAuth();
 const [search,setSearch]=useState("");
 const [page,setPage]=useState(0);
 const [selected,setSelected]=useState<number|null>(null);
 const viewButton=useRef<HTMLButtonElement|null>(null);
 const [subject,setSubject]=useState("");
 const [message,setMessage]=useState("");
 const [note,setNote]=useState("");
 const [confirm,setConfirm]=useState(false);
 const allowed=user?.role==="admin";
 const list=trpc.admin.customers.useQuery({search,page},{enabled:allowed,retry:false});
 const detail=trpc.admin.detail.useQuery({id:selected??0},{enabled:allowed&&selected!==null,retry:false});
 const utils=trpc.useUtils();
 const email=trpc.admin.email.useMutation({onSuccess:()=>{toast.success("Email accepted by provider");setMessage("");setSubject("");setConfirm(false);utils.admin.detail.invalidate()},onError:e=>{toast.error(e.message);setConfirm(false);utils.admin.detail.invalidate()}});
 const save=trpc.admin.note.useMutation({onSuccess:()=>{setNote("");utils.admin.detail.invalidate();toast.success("Note saved")},onError:e=>toast.error(e.message)});
 const pending=save.isPending||email.isPending;
 if(loading)return <p className="p-6">Checking access…</p>;
 if(!allowed)return <main className="p-8"><h1 className="text-2xl font-semibold">Administrator access required</h1><p>This area is restricted to platform administrators.</p><Link href="/login?return=%2Fadmin" className="mt-3 inline-block rounded-lg border px-4 py-2">Sign in with an authorized administrator account</Link></main>;
 return <main className="w-full min-w-0 p-4 text-foreground md:p-8"><header className="mb-8 flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">FlowDocs · Private operations</p><h1 className="text-3xl font-bold">Admin Command Center</h1><p className="text-muted-foreground">Customer accounts, subscriptions and support</p></div><Link href="/dashboard" className="rounded-lg border px-4 py-2">Back to workspace</Link></header>
 <div className={panel+" mb-6"}><p className="text-sm text-muted-foreground">Platform-wide registered accounts</p><p className="text-4xl font-bold">{list.data?.total??"—"}</p><p className="text-xs text-muted-foreground">Includes administrator and test accounts</p></div>
 <section className={panel}><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Customer directory</h2><input aria-label="Search customers" className={field+" max-w-sm"} placeholder="Search name or email" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/></div>
 {list.isError?<p role="alert">Unable to load customers: {list.error.message}</p>:list.isLoading?<p>Loading customer records…</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-muted-foreground"><tr>{["Customer","Plan","Status","Renewal / end","Registered","Last login",""].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{list.data?.customers.map(c=><tr key={c.id} className="border-b"><td className="p-3"><strong>{c.name??"Unnamed account"}</strong><div>{c.email??"No email"}</div><div className="text-xs text-muted-foreground">{c.organization} {c.role==="admin"?"· Admin":""}</div></td><td className="p-3 capitalize">{c.billing.plan??(c.billing.status==="free"?"Free":"Unknown")}</td><td className="p-3">{c.billing.status}</td><td className="p-3">{date(c.billing.renewalAt)}{c.billing.cancelAtPeriodEnd?" (ends)":""}</td><td className="p-3">{date(c.createdAt)}</td><td className="p-3">{date(c.lastSignedIn)}</td><td className="p-3"><button className={button} type="button" aria-haspopup="dialog" aria-label={`View ${c.name??c.email??"customer"}`} onClick={e=>{viewButton.current=e.currentTarget;setSelected(c.id);setSubject("");setMessage("");setNote("");setConfirm(false)}}>View</button></td></tr>)}</tbody></table>{!list.data?.customers.length&&<p className="p-4">No matching accounts.</p>}</div>}
 <div className="mt-4 flex items-center gap-3"><button className={button} disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page+1}</span><button className={button} disabled={(page+1)*25>=(list.data?.matches??0)} onClick={()=>setPage(p=>p+1)}>Next</button></div></section>
 <Dialog open={selected!==null} onOpenChange={open=>{if(!open&&!pending)setSelected(null)}}>
 {selected!==null&&<DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-4xl" showCloseButton={!pending} onCloseAutoFocus={e=>{e.preventDefault();viewButton.current?.focus()}} onPointerDownOutside={e=>e.preventDefault()} onEscapeKeyDown={e=>{if(pending)e.preventDefault()}}>
 <DialogHeader className="pr-8"><DialogTitle>Customer profile</DialogTitle><DialogDescription>Review account usage, feedback, notes and customer correspondence.</DialogDescription></DialogHeader>
 {detail.isError?<div role="alert" className="rounded-lg border p-4"><p>Unable to load profile: {detail.error.message}</p><button type="button" className={button+" mt-3"} onClick={()=>detail.refetch()}>Try again</button></div>:!detail.data?<p role="status" className="py-6">Loading profile…</p>:<><h3 className="mt-4 break-words font-bold">{detail.data.customer.name} · {detail.data.customer.email}</h3><p className="mb-4">Documents created: {detail.data.usage.created} · Completed: {detail.data.usage.completed}</p><div className="grid min-w-0 gap-5 md:grid-cols-2"><div><h3 className="mb-2 font-semibold">Customer feedback</h3>{detail.data.feedback.length===0?<p>No feedback submitted yet.</p>:detail.data.feedback.map(f=><article key={f.id} className="mb-3 rounded-lg border p-3"><p className="text-sm font-semibold">{f.category} · {f.rating??"—"}/5 · {date(f.createdAt)}</p><p className="whitespace-pre-wrap break-words">{f.message}</p></article>)}<h3 className="my-3 font-semibold">Internal notes & email history</h3>{detail.data.activity.map(a=><p key={a.id} className="mb-2 break-words text-sm">{date(a.createdAt)} · {a.action} · {a.detail}</p>)}<form className="space-y-2" onSubmit={e=>{e.preventDefault();if(!pending)save.mutate({id:selected,message:note})}}><textarea aria-label="Internal note" className={field} required maxLength={4000} placeholder="Add a private note" value={note} onChange={e=>setNote(e.target.value)}/><button className={button} disabled={pending}>Save note</button></form></div><form className="space-y-3" onSubmit={e=>{e.preventDefault();if(pending)return;if(confirm)email.mutate({id:selected,subject,message});else setConfirm(true)}}><h3 className="font-semibold">Email customer</h3><p className="text-sm">To: {detail.data.customer.email??"No email address"}</p><input aria-label="Email subject" className={field} required maxLength={160} value={subject} onChange={e=>{setSubject(e.target.value);setConfirm(false)}} placeholder="Subject"/><textarea aria-label="Email message" className={field} rows={8} required maxLength={10000} value={message} onChange={e=>{setMessage(e.target.value);setConfirm(false)}} placeholder="Write your message"/>{confirm&&<p role="status">Confirm sending this email to {detail.data.customer.email}.</p>}<button className={button} disabled={pending||!detail.data.customer.email}>{confirm?"Confirm send":"Review email"}</button>{confirm&&<button type="button" className="ml-3" onClick={()=>setConfirm(false)}>Cancel</button>}</form></div></>}</DialogContent>}
 </Dialog>
 </main>;
}
