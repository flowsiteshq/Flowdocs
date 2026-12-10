import {useEffect,useState} from "react";
import {useAuth} from "@/_core/hooks/useAuth";
import {trpc} from "@/lib/trpc";
import {Button} from "@/components/ui/button";
import {Textarea} from "@/components/ui/textarea";
import {Sparkles} from "lucide-react";
import {Link} from "wouter";
type Message={role:"user"|"assistant";content:string};
export default function KaiPage(){
 const {user}=useAuth();
 const initialMode=()=>{const value=new URLSearchParams(window.location.search).get("mode");return value==="review"||value==="help"?value:"draft";};
 const [mode,setMode]=useState<"draft"|"review"|"help">(initialMode);
 const [messages,setMessages]=useState<Message[]>([]);
 const [input,setInput]=useState("");
 useEffect(()=>{try{const raw=sessionStorage.getItem("flowdocs_kai_prompt");sessionStorage.removeItem("flowdocs_kai_prompt");if(!raw)return;const draft=JSON.parse(raw);if(draft.userId===user?.id&&typeof draft.value==="string"&&["draft","review","help"].includes(draft.mode)){setMode(draft.mode);setInput(draft.value.slice(0,12000));}}catch{}},[user?.id]);
 const available=trpc.kai.available.useQuery();
 const chat=trpc.kai.chat.useMutation();
 const send=async()=>{if(!input.trim()||chat.isPending)return;const next:Message[]=[...messages,{role:"user",content:input.trim()}];while(next.length>12||next.reduce((n,m)=>n+m.content.length,0)>48000)next.shift();try{const result=await chat.mutateAsync({mode,messages:next});setMessages([...next,{role:"assistant",content:result.reply}]);setInput("");}catch{}finally{void available.refetch();}};
 const ready=available.data?.configured && available.data.used<available.data.limit;
 return <main className="mx-auto max-w-4xl p-4 md:p-8 space-y-5"><header className="rounded-2xl bg-slate-900 text-white p-6"><h1 className="text-3xl font-semibold flex items-center gap-3"><Sparkles/> Meet Kai</h1><p className="mt-2 text-slate-200">Your intelligent document drafting and review assistant.</p>{available.data&&<p className="mt-3 text-sm">{available.data.used} / {available.data.limit} AI requests this month</p>}</header>
 <div className="flex flex-wrap gap-2">{(["draft","review","help"] as const).map(m=><Button key={m} variant={mode===m?"default":"outline"} disabled={chat.isPending} onClick={()=>{setMode(m);setMessages([]);setInput("");chat.reset();}}>{m==="draft"?"Create agreement":m==="review"?"Review contract":"Ask Kai"}</Button>)}</div>
 {available.isPending?<p role="status">Checking your AI access…</p>:available.isError?<p role="alert">Unable to check AI access. Please reload.</p>:!available.data?.configured?<p role="status">Kai is not configured.</p>:!available.data.limit?<p>Choose an active subscription to use Kai. <Link href="/upgrade">View plans</Link></p>:!ready?<p>Monthly AI allowance reached.</p>:null}
 <section aria-live="polite" className="grid gap-4">{messages.map((m,i)=><article key={i} className="rounded-xl border p-4 whitespace-pre-wrap break-words"><strong>{m.role==="user"?"You":"Kai"}</strong><p>{m.content}</p></article>)}</section>
 <p className="text-sm text-muted-foreground">Text you submit is processed by OpenAI. Remove unnecessary confidential or personal information. Drafts and reviews require human verification.</p>
 <Textarea aria-label="Message Kai" value={input} maxLength={12000} disabled={chat.isPending} onChange={e=>setInput(e.target.value)} placeholder={mode==="review"?"Paste contract text for review and summary…":"Describe your agreement or ask a question…"} rows={6}/>
 <Button disabled={!ready||!input.trim()||chat.isPending} onClick={send}>{chat.isPending?"Kai is working…":"Send to Kai"}</Button>{chat.error&&<p role="alert">{chat.error.message}</p>}
 </main>;
}
