import { createHash, createHmac, randomBytes } from "node:crypto";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { parse } from "cookie";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { documents, documentRecipients, receivedAccessChallenges } from "../drizzle/schema";
import { completionDownloadAvailable, exactRecipientEmail, verifiedAccountEmail } from "../shared/completionAccess";
import { getDb, getSigningRequest } from "./db";
import { sdk } from "./_core/sdk";
import { storageConfigured, storageRead } from "./storage";
import { sendTransactionalEmail, transactionalEmailConfigured } from "./completionEmails";

const RECOVERY_COOKIE="__Secure-flowdocs-received";
const MINUTE=60_000;
const cookieOptions={httpOnly:true,secure:true,sameSite:"strict" as const,path:"/api/received"};
const normalizedEmail=z.string().trim().max(320).email().transform(exactRecipientEmail);
const validToken=z.string().regex(/^[a-f0-9]{64}$/);
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
function recoveryKey(){
  const secret=process.env.JWT_SECRET;
  if(!secret||secret.length<32)throw new Error("Verification unavailable");
  return createHmac("sha256",secret).update("flowdocs/received-only/v1").digest();
}
export async function createReceivedSession(email:string){
  return new SignJWT({email:exactRecipientEmail(email)}).setProtectedHeader({alg:"HS256"}).setAudience("flowdocs-received-only").setIssuer("flowdocs").setExpirationTime("30m").sign(recoveryKey());
}
export async function readReceivedSession(token:string|undefined){
  if(!token)return null;
  try{
    const {payload}=await jwtVerify(token,recoveryKey(),{audience:"flowdocs-received-only",issuer:"flowdocs",algorithms:["HS256"]});
    const email=normalizedEmail.safeParse(payload.email);
    return email.success?email.data:null;
  }catch{return null}
}
async function accessEmail(req:Request){
  // Account matching is intentionally based only on the authenticated, verified email.
  // Temporary guest access is explicitly selected and never changes the workspace account.
  if(req.query.mode==="guest")return readReceivedSession(parse(req.headers.cookie??"")[RECOVERY_COOKIE]);
  try{return verifiedAccountEmail(await sdk.authenticateRequest(req))}catch{return null}
}
async function receivedRows(email:string,documentId?:number){
  const db=await getDb();if(!db)throw new Error("Workspace unavailable");
  const normalized=exactRecipientEmail(email);
  const rows=await db.select({id:documents.id,title:documents.title,completedAt:documents.completedAt,pageCount:documents.pageCount,key:documents.completionKey,recipientEmail:documentRecipients.email})
    .from(documentRecipients).innerJoin(documents,eq(documents.id,documentRecipients.documentId))
    .where(and(eq(documents.status,"completed"),eq(documentRecipients.status,"signed"),isNotNull(documents.completionKey),sql`LOWER(TRIM(${documentRecipients.email})) = ${normalized}`,documentId?eq(documents.id,documentId):undefined))
    .orderBy(desc(documents.completedAt));
  // MySQL's default collation can be accent-insensitive; verify exact normalized identity as well.
  return Array.from(new Map(rows.filter(row=>exactRecipientEmail(row.recipientEmail)===normalized).map(row=>[row.id,row])).values());
}
function privateResponse(res:Response){res.set({"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"});}
function trustedOrigin(req:Request){
  try{return req.headers.origin===new URL(process.env.FLOWDOCS_PUBLIC_URL!).origin}catch{return false}
}
async function servePdf(res:Response,key:string,title:string,download=true){
  if(!storageConfigured()){res.status(503).send("PDF temporarily unavailable");return;}
  const bytes=await storageRead(key);
  const name=title.replace(/[^a-zA-Z0-9 _.-]/g,"_").replace(/\.pdf$/i,"").trim().slice(0,120)||"FlowDocs";
  res.type("application/pdf").set("Content-Disposition",(download?"attachment":"inline")+'; filename="'+name+' - signed.pdf"').send(bytes);
}
const ipRequests=new Map<string,{count:number,start:number}>();
function withinIpLimit(ip:string){
  const now=Date.now();
  for(const [key,value] of Array.from(ipRequests.entries()))if(now-value.start>=60*MINUTE)ipRequests.delete(key);
  if(ipRequests.size>=10_000&&!ipRequests.has(ip))return false;
  const row=ipRequests.get(ip)??{count:0,start:now};
  row.count++;ipRequests.set(ip,row);return row.count<=12;
}
export async function requestReceivedAccess(email:string){
  if(!transactionalEmailConfigured())throw new Error("Email verification temporarily unavailable.");
  const db=await getDb();if(!db)throw new Error("Workspace unavailable.");
  // Do not send verification mail to arbitrary addresses without signed agreements.
  if(!(await receivedRows(email)).length)return;
  const token=randomBytes(32).toString("hex");
  const now=new Date();
  const accepted=await db.transaction(async tx=>{
    const [row]=await tx.select().from(receivedAccessChallenges).where(eq(receivedAccessChallenges.email,email)).for("update");
    if(row&&(now.getTime()-row.lastRequestedAt.getTime()<MINUTE || (now.getTime()-row.windowStartedAt.getTime()<60*MINUTE&&row.requests>=3)))return false;
    const reset=!row||now.getTime()-row.windowStartedAt.getTime()>=60*MINUTE;
    const changes={tokenHash:hash(token),expiresAt:new Date(now.getTime()+15*MINUTE),consumedAt:null,windowStartedAt:reset?now:row.windowStartedAt,lastRequestedAt:now,requests:reset?1:row.requests+1};
    await tx.insert(receivedAccessChallenges).values({email,...changes}).onDuplicateKeyUpdate({set:changes});
    return true;
  });
  if(!accepted)return;
  const url=new URL("/received",process.env.FLOWDOCS_PUBLIC_URL!);
  url.hash="verify="+token;
  await sendTransactionalEmail(email,"Verify your FlowDocs document access","Use this private link to verify your email and access the completed agreements you have signed:\n\n"+url.href+"\n\nThe link expires in 15 minutes and can only be confirmed once. If you did not request this, ignore this message.\n\nFlowDocs","received-verification-"+hash(token));
}
async function consumeChallenge(token:string){
  const db=await getDb();if(!db)throw new Error("Verification unavailable");
  return db.transaction(async tx=>{
    const [row]=await tx.select().from(receivedAccessChallenges).where(eq(receivedAccessChallenges.tokenHash,hash(token))).for("update");
    if(!row||row.consumedAt||row.expiresAt<=new Date())return null;
    const session=await createReceivedSession(row.email);
    await tx.update(receivedAccessChallenges).set({consumedAt:new Date()}).where(eq(receivedAccessChallenges.tokenHash,row.tokenHash));
    return session;
  });
}
export function registerReceivedDocuments(app:Express){
  app.use("/api/received",(_req,res,next)=>{privateResponse(res);next()});
  app.get("/api/completed/:token",async(req,res)=>{
    privateResponse(res);
    try{
      const request=await getSigningRequest(req.params.token);
      if(!request||request.recipient.status!=="signed"){res.status(404).json({available:false});return;}
      if(request.document.status!=="completed"||!request.document.completionKey||!completionDownloadAvailable(request.document.completedAt)){
        res.status(410).json({available:false});return;
      }
      res.json({available:true,title:request.document.title,expiresAt:new Date(new Date(request.document.completedAt!).getTime()+72*60*MINUTE).toISOString()});
    }catch{res.status(503).json({available:false})}
  });
  app.get("/api/completed/:token/pdf",async(req,res)=>{
    privateResponse(res);
    try{
      const request=await getSigningRequest(req.params.token);
      if(!request||request.recipient.status!=="signed"||request.document.status!=="completed"||!request.document.completionKey){res.status(404).send("Signed PDF not found");return;}
      if(!completionDownloadAvailable(request.document.completedAt)){res.status(410).send("This download link has expired. Verify your signing email at /received to retrieve your copy.");return;}
      await servePdf(res,request.document.completionKey,request.document.title);
    }catch{res.status(503).send("PDF temporarily unavailable")}
  });
  app.post("/api/received/request",async(req,res)=>{
    if(!trustedOrigin(req)){res.status(403).json({error:"Request not allowed."});return}
    const email=normalizedEmail.safeParse(req.body?.email);
    if(!email.success){res.status(400).json({error:"Enter a valid email address."});return}
    if(!withinIpLimit(req.ip??"unknown")){res.status(429).json({error:"Please wait before requesting another link."});return}
    if(!transactionalEmailConfigured()){res.status(503).json({error:"Email verification is temporarily unavailable."});return}
    // Same response for known and unknown addresses. Email work happens outside the HTTP response.
    res.status(202).json({accepted:true});
    void requestReceivedAccess(email.data).catch(()=>console.warn("Received document verification email could not be queued"));
  });
  app.post("/api/received/verify",async(req,res)=>{
    if(!trustedOrigin(req)){res.status(403).json({error:"Request not allowed."});return}
    const token=validToken.safeParse(req.body?.token);
    if(!token.success){res.status(400).json({error:"Invalid or expired verification link."});return}
    try{
      const session=await consumeChallenge(token.data);
      if(!session){res.status(410).json({error:"This link has expired or has already been used. Request a new link."});return}
      res.cookie(RECOVERY_COOKIE,session,{...cookieOptions,maxAge:30*MINUTE});
      res.json({verified:true});
    }catch{res.status(503).json({error:"Verification temporarily unavailable."})}
  });
  app.post("/api/received/end",async(req,res)=>{
    if(!trustedOrigin(req)){res.status(403).json({error:"Request not allowed."});return}
    res.clearCookie(RECOVERY_COOKIE,cookieOptions);res.json({success:true});
  });
  app.get("/api/received/list",async(req,res)=>{
    try{
      const email=await accessEmail(req);
      if(!email){res.status(401).json({error:"Verify the email you signed with."});return}
      const rows=await receivedRows(email);
      res.json({email,documents:rows.map(({id,title,completedAt,pageCount})=>({id,title,completedAt,pageCount}))});
    }catch{res.status(503).json({error:"Received documents temporarily unavailable."})}
  });
  app.get("/api/received/:id/pdf",async(req,res)=>{
    try{
      const email=await accessEmail(req);
      if(!email){res.status(401).send("Verify your signing email first.");return}
      const id=Number(req.params.id);
      if(!Number.isSafeInteger(id)||id<1){res.status(404).send("PDF not found");return;}
      const [doc]=await receivedRows(email,id);
      if(!doc?.key){res.status(404).send("PDF not found");return;}
      await servePdf(res,doc.key,doc.title,req.query.download==="1");
    }catch{res.status(503).send("PDF temporarily unavailable")}
  });
}
