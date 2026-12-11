import { and, asc, eq, lte } from "drizzle-orm";
import { users, welcomeEmails } from "../drizzle/schema";
import { getDb, getUserByOpenId, upsertUser } from "./db";
import { ENV } from "./_core/env";
import { sendTransactionalEmail, transactionalEmailConfigured } from "./completionEmails";

type GoogleAccount = {openId:string;email:string;name:string|null};
function duplicateKey(error:unknown):boolean {
  const e=error as {code?:string;cause?:unknown}|null;
  return !!e&&(e.code==="ER_DUP_ENTRY"||!!e.cause&&duplicateKey(e.cause));
}

// Called only after Google validates the ID token and verifies its email.
export function isConfiguredGoogleAdministrator(identity:GoogleAccount){
  const configured=process.env.FLOWDOCS_PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  return Boolean(configured && identity.email.trim().toLowerCase()===configured);
}

// New account and welcome job commit together. Existing accounts never get backfilled.
export async function registerGoogleAccount(identity:GoogleAccount){
  const db=await getDb();
  if(!db)throw new Error("Workspace unavailable");
  const admin=isConfiguredGoogleAdministrator(identity)||identity.openId===ENV.ownerOpenId;
  const user={...identity,loginMethod:"google",lastSignedIn:new Date(),role:admin?"admin" as const:"user" as const};
  const update={...identity,loginMethod:"google",lastSignedIn:user.lastSignedIn,...(admin?{role:"admin" as const}:{})};
  if(await getUserByOpenId(identity.openId)){
    await upsertUser(update);return false;
  }
  try{
    await db.transaction(async tx=>{
      const [insert]=await tx.insert(users).values(user);
      await tx.insert(welcomeEmails).values({userId:insert.insertId,email:identity.email,name:(identity.name??"").trim().slice(0,255),copyVersion:2});
    });
    return true;
  }catch(error){
    // Simultaneous signups for the same verified Google identity: only the winner queues mail.
    if(!duplicateKey(error)||!await getUserByOpenId(identity.openId))throw error;
    await upsertUser(update);
    return false;
  }
}
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
export function welcomeEmailCopy(name:string,baseUrl:string,copyVersion=2){
  const nameText=name.trim()||"there";
  const base=new URL(baseUrl);
  const dashboard=new URL("/dashboard",base).href;
  const support=new URL("/support",base).href;
  const features=[
    ["Electronic signatures","Send documents for signing and track their progress."],
    ["Kai AI","Get help drafting and preparing agreements."],
    ["Document templates","Save and reuse your most common forms."],
    ["Design Studio","Create personalized signatures, company branding and seals."],
    ["Document management","Organize signed agreements and access completed PDF copies."],
  ];
  const featureText=copyVersion>=2?"\n\nExplore what you can do with FlowDocs:\n"+features.map(([title,detail])=>"- "+title+": "+detail).join("\n"):"";
  const featureHtml=copyVersion>=2?'<h2 style="font-size:18px">Explore what you can do with FlowDocs</h2><ul style="padding-left:22px">'+features.map(([title,detail])=>'<li style="margin-bottom:9px"><strong>'+escapeHtml(title)+'</strong> — '+escapeHtml(detail)+'</li>').join("")+"</ul>":"";
  return {
    subject:"Welcome to FlowDocs — let's get you started!",
    text:"Hi "+nameText+",\n\nWelcome to FlowDocs! Your account is ready.\n\nCreate or upload your first document, add signatures and invite recipients to sign. Use Kai AI to help prepare agreements and keep your completed documents organized in your workspace."+featureText+"\n\nOpen your workspace: "+dashboard+"\n\nNeed help? "+support+"\n\nWe're glad you're here.\nThe FlowDocs Team",
    html:'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Welcome to FlowDocs</title></head><body style="margin:0;background:#eef3fa;color:#142840;font:16px/1.55 Arial,sans-serif"><main style="max-width:600px;margin:24px auto;background:#fff;border:1px solid #dce6f3;border-radius:16px;padding:28px"><div style="font-weight:800;color:#145de2;font-size:24px">FlowDocs</div><p style="color:#145de2;font-size:13px;font-weight:bold;letter-spacing:1px">YOUR WORKSPACE IS READY</p><h1 style="font-size:28px;line-height:1.3">Welcome to FlowDocs!</h1><p>Hi '+escapeHtml(nameText)+',</p><p>Thank you for joining FlowDocs. We’re excited to help you simplify documents and electronic signatures.</p><h2 style="font-size:18px">Get started in three simple steps</h2><ol><li>Create or upload a document.</li><li>Add signature fields and invite recipients to sign.</li><li>Track and organize your completed agreements.</li></ol><p>Need help drafting an agreement? Meet Kai AI in your workspace.</p>'+featureHtml+'<p style="margin:26px 0"><a href="'+escapeHtml(dashboard)+'" style="display:inline-block;background:#145de2;color:white;padding:14px 22px;border-radius:8px;text-decoration:none;font-weight:700">Open your workspace</a></p><hr style="border:0;border-top:1px solid #dce6f3"><p>Questions? <a href="'+escapeHtml(support)+'" style="color:#145de2">Visit our support center.</a></p><p>We’re glad you’re here!<br>The FlowDocs Team</p><p style="font-size:12px;color:#64758a">You received this account welcome email because you registered for FlowDocs.</p></main></body></html>',
  };
}
let processing=false;
export async function processWelcomeEmails(){
  if(processing||!transactionalEmailConfigured())return;
  processing=true;
  try{
    const db=await getDb();if(!db)return;
    const due=await db.select().from(welcomeEmails).where(and(eq(welcomeEmails.state,"queued"),lte(welcomeEmails.nextAt,new Date()))).orderBy(asc(welcomeEmails.nextAt)).limit(25);
    for(const job of due){
      const where=eq(welcomeEmails.userId,job.userId);
      const row=await db.transaction(async tx=>{
        const [current]=await tx.select().from(welcomeEmails).where(where).for("update");
        if(!current||current.state!=="queued"||current.nextAt>new Date())return null;
        // Stay inside the provider's idempotency period to avoid duplicate welcome messages.
        if(current.attempts>=6||Date.now()-current.createdAt.getTime()>=23*60*60*1000){
          await tx.update(welcomeEmails).set({state:"failed"}).where(where);return null;
        }
        await tx.update(welcomeEmails).set({attempts:current.attempts+1,nextAt:new Date(Date.now()+120000)}).where(where);
        return {...current,attempts:current.attempts+1};
      });
      if(!row)continue;
      const copy=welcomeEmailCopy(row.name,process.env.FLOWDOCS_PUBLIC_URL!,row.copyVersion);
      const result=await sendTransactionalEmail(row.email,copy.subject,copy.text,"flowdocs-welcome-"+row.userId,copy.html);
      await db.update(welcomeEmails).set(result.ok?{state:"sent",sentAt:new Date()}:{state:result.retryable&&row.attempts<6?"queued":"failed",nextAt:new Date(Date.now()+Math.min(60,2**row.attempts)*60000)}).where(where);
    }
  }catch{console.warn("Welcome email scheduler could not finish its check")}finally{processing=false}
}
export function startWelcomeEmailScheduler(){
  if(process.env.NODE_ENV!=="production")return;
  const timer=setInterval(()=>void processWelcomeEmails(),60000);timer.unref();
  void processWelcomeEmails();
}
