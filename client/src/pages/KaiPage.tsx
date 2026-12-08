import {useState} from "react";
import {trpc} from "@/lib/trpc";
import {Button} from "@/components/ui/button";
import {Textarea} from "@/components/ui/textarea";
import {Sparkles} from "lucide-react";
type Message={role:"user"|"assistant";content:string};
export default function KaiPage(){
 const [mode,setMode]=useState<"draft"|"review"|"help">("draft");
 const [messages,setMessages]=useState<Message[]>([]);
 const [input,setInput]=useState("");
 const available=trpc.kai.available.useQuery();
 const chat=trpc.kai.chat.useMutation();
 const send=async()=>{if(!input.trim()||chat.isPending)return;const next:Message[]=[...messages,{role:"user",content:input.trim()}].slice(-12) as Message[];try{const result=await chat.mutateAsync({mode,messages:next});setMessages([...next,{role:"assistant",content:result.reply}]);setInput("");}catch{}};
 return <main style={{maxWidth:900,margin:"auto",padding:24}}><h1 style={{fontSize:36,fontWeight:600,display:"flex",gap:12,alignItems:"center"}}><Sparkles/> Meet Kai</h1><p>Your document drafting and review assistant.</p><div style={{display:"flex",gap:8,flexWrap:"wrap",margin:"24px 0"}}>{(["draft","review","help"] as const).map(m=><Button key={m} variant={mode===m?"default":"outline"} disabled={chat.isPending} onClick={()=>{setMode(m);setMessages([]);setInput("");chat.reset();}}>{m==="draft"?"Create agreement":m==="review"?"Review contract":"Ask Kai"}</Button>)}</div>
 {!available.data&&<p role="status">Kai AI is not available yet. An administrator must configure the AI service.</p>}
 <section aria-live="polite" style={{display:"grid",gap:16,marginBottom:24}}>{messages.map((m,i)=><article key={i} style={{padding:16,border:"1px solid #dce1eb",borderRadius:12,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}><strong>{m.role==="user"?"You":"Kai"}</strong><p>{m.content}</p></article>)}</section>
 <p style={{fontSize:13}}>Text you submit is processed by the AI provider. Remove unnecessary personal or confidential information. Drafts and reviews require human verification.</p>
 <Textarea aria-label="Message Kai" value={input} maxLength={12000} onChange={e=>setInput(e.target.value)} placeholder={mode==="review"?"Paste contract text to review...":"Describe the agreement or ask a question..."} rows={6}/>
 <Button disabled={!available.data||!input.trim()||chat.isPending} onClick={send}>{chat.isPending?"Kai is working…":"Send to Kai"}</Button>{chat.error&&<p role="alert">{chat.error.message}</p>}
 </main>;
}
