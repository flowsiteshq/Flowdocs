import { createHash } from "node:crypto";
import { and, asc, eq, lte } from "drizzle-orm";
import { completionEmails, documents, documentRecipients, documentEvents, users } from "../drizzle/schema";
import { completionAudience, completionDownloadAvailable } from "../shared/completionAccess";
import { getDb } from "./db";

export function transactionalEmailConfigured(){
  return Boolean(process.env.RESEND_API_KEY && process.env.FLOWDOCS_FROM_EMAIL && process.env.FLOWDOCS_PUBLIC_URL);
}
export async function sendTransactionalEmail(to:string,subject:string,text:string,idempotencyKey:string,html?:string){
  if(!transactionalEmailConfigured())return {ok:false,retryable:true};
  try{
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",
      headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":idempotencyKey},
      body:JSON.stringify({from:process.env.FLOWDOCS_FROM_EMAIL,to:[to],subject:subject.replace(/[\r\n]/g," "),text,...(html?{html}:{})}),
      signal:AbortSignal.timeout(10000),
    });
    return {ok:response.ok,retryable:response.status===429||response.status>=500};
  }catch{return {ok:false,retryable:true}}
}
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
const linkButton=(url:string,label:string)=>'<a href="'+escapeHtml(url)+'" style="display:inline-block;background:#145de2;color:#fff;padding:14px 22px;border-radius:8px;text-decoration:none;font-weight:700">'+escapeHtml(label)+'</a>';
export function completionEmailCopy(title:string,name:string,download:string|null,received:string,ownerLink?:string){
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Completed agreement</title></head><body style="margin:0;background:#eef3fa;color:#142840;font-family:Arial,sans-serif;font-size:16px;line-height:1.55"><main style="max-width:600px;margin:24px auto;background:#fff;border:1px solid #dce6f3;border-radius:16px;padding:28px"><div style="font-weight:800;color:#145de2;font-size:24px">FlowDocs</div><p style="color:#167a55;font-weight:bold">ALL SIGNATURES COLLECTED</p><h1 style="font-size:26px;line-height:1.3">Your agreement is complete.</h1><p>Hello '+escapeHtml(name)+',</p><p>Everyone has signed <strong>'+escapeHtml(title)+'</strong>. Your final signed PDF is ready.</p>'+(download?'<p>'+linkButton(download,"Download signed PDF")+'</p><p>This secure download link is available for 72 hours from completion.</p>':"")+(ownerLink?'<p>'+linkButton(ownerLink,"Open in your workspace")+'</p>':"")+'<hr style="border:0;border-top:1px solid #dce6f3;margin:24px 0"><p>Your signed agreement remains securely saved. Use the verified email you signed with to retrieve your copy, even after the link expires.</p><p><a href="'+escapeHtml(received)+'" style="color:#145de2;font-weight:700">Find my signed agreements</a></p><p style="color:#64758a;font-size:13px">You received this transactional email because you sent or signed this agreement. No paid plan is needed to retrieve it.</p></main></body></html>';
  return {html,
    subject:"Completed: "+title,
    text:"Hello "+name+",\n\nEveryone has signed "+title+". The final signed PDF is ready.\n\n"+(download?"Download your completed agreement (available for 72 hours from completion):\n"+download+"\n\n":"")+"Your agreement remains securely saved. "+(ownerLink?"Open your workspace copy:\n"+ownerLink+"\n\n":"")+"Find agreements you have signed using your verified signing email:\n"+received+"\n\nNo account is required during the download window. If the link has expired, verify the email you signed with to retrieve your copy for free.\n\nFlowDocs",
  };
}
type DB=NonNullable<Awaited<ReturnType<typeof getDb>>>;
type TX=Parameters<Parameters<DB["transaction"]>[0]>[0];
export async function enqueueCompletionEmails(tx:TX,documentId:number,ownerId:number,recipients:{email:string;name:string;id:number;status:string}[]){
  const [owner]=await tx.select({name:users.name,email:users.email}).from(users).where(eq(users.id,ownerId)).limit(1);
  const audience=completionAudience(recipients,owner);
  if(audience.length) await tx.insert(completionEmails).values(audience.map(person=>({documentId,...person}))).onDuplicateKeyUpdate({set:{documentId}});
}
export async function queueExistingCompletion(ownerId:number,documentId:number){
  const db=await getDb();if(!db)throw new Error("Workspace unavailable");
  if(!transactionalEmailConfigured())throw new Error("Completion email delivery is not configured.");
  await db.transaction(async tx=>{
    const [doc]=await tx.select().from(documents).where(and(eq(documents.ownerId,ownerId),eq(documents.id,documentId))).for("update");
    if(!doc||doc.status!=="completed"||!doc.completionKey)throw new Error("A completed agreement is required.");
    const recipients=await tx.select().from(documentRecipients).where(eq(documentRecipients.documentId,documentId));
    await enqueueCompletionEmails(tx,doc.id,doc.ownerId,recipients);
  });
  void processCompletionEmails();
  return {queued:true};
}
export async function completionEmailStatus(ownerId:number,documentId:number){
  const db=await getDb();if(!db)throw new Error("Workspace unavailable");
  const [doc]=await db.select({id:documents.id}).from(documents).where(and(eq(documents.ownerId,ownerId),eq(documents.id,documentId),eq(documents.status,"completed"))).limit(1);
  if(!doc)throw new Error("Completed agreement not found.");
  const rows=await db.select({email:completionEmails.email,state:completionEmails.state,sentAt:completionEmails.sentAt}).from(completionEmails).where(eq(completionEmails.documentId,documentId));
  return rows;
}
let processing=false;
export async function processCompletionEmails(){
  if(processing||!transactionalEmailConfigured())return;
  processing=true;
  try{
    const db=await getDb();if(!db)return;
    const now=new Date();
    const due=await db.select().from(completionEmails).where(and(eq(completionEmails.state,"queued"),lte(completionEmails.nextAt,now))).orderBy(asc(completionEmails.nextAt)).limit(25);
    for(const queued of due){
      const where=and(eq(completionEmails.documentId,queued.documentId),eq(completionEmails.email,queued.email));
      const row=await db.transaction(async tx=>{
        const [current]=await tx.select().from(completionEmails).where(where).for("update");
        if(!current||current.state!=="queued"||current.nextAt>new Date())return null;
        // Provider idempotency keys last 24h. Stop within that interval rather than risk a duplicate.
        if(current.attempts>=6||Date.now()-current.createdAt.getTime()>=23*60*60*1000){
          await tx.update(completionEmails).set({state:"failed"}).where(where);return null;
        }
        await tx.update(completionEmails).set({attempts:current.attempts+1,nextAt:new Date(Date.now()+2*60*1000)}).where(where);
        return {...current,attempts:current.attempts+1};
      });
      if(!row)continue;
      const [doc]=await db.select().from(documents).where(eq(documents.id,row.documentId)).limit(1);
      if(!doc||doc.status!=="completed"||!doc.completionKey||!doc.completedAt){
        await db.update(completionEmails).set({state:"failed"}).where(where);continue;
      }
      const base=new URL(process.env.FLOWDOCS_PUBLIC_URL!);
      // Use a fixed payload across retries (including the same expiring link).
      const [recipient]=row.recipientId?await db.select().from(documentRecipients).where(and(eq(documentRecipients.id,row.recipientId),eq(documentRecipients.documentId,doc.id),eq(documentRecipients.status,"signed"))).limit(1):[];
      if(row.recipientId&&!recipient){await db.update(completionEmails).set({state:"failed"}).where(where);continue;}
      const download=recipient&&completionDownloadAvailable(doc.completedAt,row.createdAt.getTime())?new URL("/completed/"+encodeURIComponent(recipient.signingToken),base).href:null;
      const copy=completionEmailCopy(doc.title,row.name,download,new URL("/received",base).href,row.recipientId===null?new URL("/documents/"+doc.id,base).href:undefined);
      const key="completion-"+row.documentId+"-"+createHash("sha256").update(row.email).digest("hex");
      const result=await sendTransactionalEmail(row.email,copy.subject,copy.text,key,copy.html);
      if(result.ok){
        await db.transaction(async tx=>{
          await tx.update(completionEmails).set({state:"sent",sentAt:new Date()}).where(where);
          await tx.insert(documentEvents).values({documentId:doc.id,actorName:"FlowDocs",eventType:"completion_email_sent",detail:"Completed agreement email accepted by email provider."});
        });
      }else{
        await db.update(completionEmails).set({state:result.retryable&&row.attempts<6?"queued":"failed",nextAt:new Date(Date.now()+Math.min(60,2**row.attempts)*60*1000)}).where(where);
      }
    }
  }catch{console.warn("Completion email scheduler could not finish its check")}finally{processing=false}
}
export function startCompletionEmailScheduler(){
  if(process.env.NODE_ENV!=="production")return;
  const timer=setInterval(()=>void processCompletionEmails(),60_000);timer.unref();
  void processCompletionEmails();
}
