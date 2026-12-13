import {z} from "zod";
import {MAX_DRAFT_SIGNERS} from "./draftSigners";
import {recipientRoutingError} from "./flowdocs";
export type KaiSigner={name:string;email:string};
export const kaiSignersSchema=z.array(z.object({name:z.string().trim().min(1).max(120),email:z.string().trim().email().max(320)})).min(1).max(MAX_DRAFT_SIGNERS).refine(rows=>!recipientRoutingError(rows.map((r,i)=>({...r,signingOrder:i+1}))),"Use distinct, valid signer email addresses.");
export const blankKaiSigner=()=>({name:"",email:""});
export function kaiSigningPrompt(rows:KaiSigner[]){
 const index=rows.findIndex(r=>!r.name.trim()||!z.string().email().safeParse(r.email.trim()).success);
 if(index<0)return "Got it. Those recipients are listed for review. You can say add another signer, or say continue to open the final review. Nothing has been sent.";
 return !rows[index].name.trim()?"Absolutely. Who needs to sign? Tell me the signer's full name and email address.":"What is "+rows[index].name+"'s exact email address?";
}
export function captureKaiSigner(rows:KaiSigner[],text:string):KaiSigner[]|null{
 const clean=text.trim().replace(/[.!?]+$/,"");
 if(/^(?:add|another|one more)(?: another| one more)?(?: signer| recipient)?$/i.test(clean))return rows.length<MAX_DRAFT_SIGNERS?[...rows,blankKaiSigner()]:rows;
 const index=rows.findIndex(r=>!r.name.trim()||!z.string().email().safeParse(r.email.trim()).success);
 if(index<0)return null;
 // Literal addresses or a deliberately dictated email phrase. Do not guess missing digits,
 // spelling, or domains; the sender checks the resulting exact address on screen.
 const literal=clean.match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
 const dictated=clean.match(/(?:^|[,;:]\s*|\bemail(?: is)?\s+)([A-Z0-9_+.-]+(?:\s+dot\s+[A-Z0-9_+.-]+)*\s+at\s+[A-Z0-9-]+(?:\s+dot\s+[A-Z0-9-]+)+)$/i);
 const spelled=dictated?.[1]?.replace(/\s+at\s+/i,"@").replace(/\s+dot\s+/gi,".");
 const email=literal??spelled;
 const before=literal?clean.slice(0,clean.indexOf(literal)):dictated?clean.slice(0,dictated.index!):clean;
 const name=before.replace(/^(?:the signer is|their name is|his name is|her name is|name is|(?:send|email)(?: (?:it|(?:the|this|my|our) (?:document|draft|agreement|contract)))? to|signer|recipient)\s+/i,"").replace(/\b(?:and (?:their|his|her) email is|email is|email|at)\s*$/i,"").replace(/[,;:\s]+$/,"").trim();
 const row={...rows[index]};
 if(email&&z.string().email().safeParse(email).success)row.email=email;
 const command=/^(?:please\s+)?(?:prepare|make|get|open|show|continue|go|take|switch|finish|start|review|send|sign|use|ready|retry|yes|no|okay|ok|done)\b/i.test(name)||/\b(?:signatures?|signing|documents?|drafts?|contracts?|agreements?)\b/i.test(name);
 // Workflow commands are not identities. A name explicitly supplied with an
 // address may correct an unfinished recipient, but never a completed row.
 if((!row.name||!!email)&&!command&&name.length>=2&&name.length<=120&&new RegExp("^[\\p{L}\\p{M}.'’ -]+$","u").test(name))row.name=name;
 if(row.name===rows[index].name&&row.email===rows[index].email)return null;
 return rows.map((r,i)=>i===index?row:r);
}
export function quickSigningFields(basePages:number,count:number){
 return Array.from({length:count},(_,i)=>{const page=basePages+Math.floor(i/4)+1,y=23+(i%4)*17;
 return [{draftSignerOrder:i+1,fieldType:"signature" as const,label:"Signature",isRequired:true,page,x:9,y,width:320,height:46},{draftSignerOrder:i+1,fieldType:"date" as const,label:"Date signed",isRequired:true,page,x:67,y,width:138,height:46}]}).flat();
}
