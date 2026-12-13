import { and, count, desc, eq, gt, isNull, isNotNull, lte, like, or, sql } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { waiverForms, waiverRecords } from "../drizzle/schema";
import { getDb } from "./db";
import { workspaceProcedure as protectedProcedure,publicProcedure,router } from "./_core/trpc";
import { waiverFormInput, publicWaiverSigningInput, waiverDates, waiverStatus, WAIVER_CONSENT } from "../shared/waivers";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { getBrandKit } from "./brandKit";
import { defaultBrandKit } from "../shared/brandKit";
import { buildStudioPdf } from "./studioPdf";
const idInput=z.object({id:z.number().int().positive()});
const publicToken=z.string().regex(/^[a-f0-9]{48}$/);
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
async function database(){const db=await getDb();if(!db)throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Workspace unavailable"});return db;}
const missing=()=>new TRPCError({code:"NOT_FOUND",message:"Waiver not available."});
const formOwner=(id:number,ownerId:number)=>and(eq(waiverForms.id,id),eq(waiverForms.ownerId,ownerId));
const recordOwner=(id:number,ownerId:number)=>and(eq(waiverRecords.id,id),eq(waiverRecords.ownerId,ownerId));
const limits=new Map<string,{count:number,until:number}>();
function limitSigning(ip:string){
 const now=Date.now();
 if(limits.size>=10000)limits.forEach((value,key)=>{if(value.until<=now)limits.delete(key)});
 const current=limits.get(ip);
 if(current&&current.until>now){if(current.count>=30)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Please wait before signing again."});current.count++;}
 else if(limits.size<10000)limits.set(ip,{count:1,until:now+60000});
 else throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Please try again shortly."});
}
export function waiverRecordDigest(row:{formId:number;revision:number;title:string;body:string;organization:string;businessLogo?:string|null;participant:string;signer:string;email:string;signerType:string;signature:string;signatureDrawing?:number[][][]|null;consent:string;signedAt:Date;expiresAt:Date;retainUntil:Date}){
 return hash(JSON.stringify([row.formId,row.revision,row.title,row.body,row.organization,row.participant,row.signer,row.email,row.signerType,row.signature,row.signatureDrawing??null,row.consent,row.signedAt.toISOString(),row.expiresAt.toISOString(),row.retainUntil.toISOString(),...(row.businessLogo?[hash(row.businessLogo)]:[])]));
}
const publicView=(form:typeof waiverForms.$inferSelect)=>({title:form.title,organization:form.organization,body:form.body,revision:form.revision,validityDays:form.validityDays,businessLogo:form.businessLogo??null,signerPolicy:form.signerPolicy??"either"});
const recordView=(row:typeof waiverRecords.$inferSelect)=>{const {receiptHash,ownerId,...data}=row;return {...data,status:waiverStatus(row)}};
async function receiptPdf(row:typeof waiverRecords.$inferSelect){
 const body=row.body+"\n\n## Electronic signature record\nOrganization: "+row.organization+"\nParticipant: "+row.participant+"\nSigner: "+row.signer+" ("+row.signerType+")\nEmail: "+row.email+"\nSignature: "+row.signature+"\nSigned (UTC): "+row.signedAt.toISOString()+"\nValid until (UTC): "+row.expiresAt.toISOString()+"\nRetain at least until (UTC): "+row.retainUntil.toISOString()+"\n"+(row.voidedAt?"VOIDED on "+row.voidedAt.toISOString()+"\n":"")+"Record ID: "+row.id+" · Form revision: "+row.revision+"\nConsent: "+row.consent+"\nRecord SHA-256: "+row.digest;
 const result=await buildStudioPdf(row.title,body,row.businessLogo?{...defaultBrandKit,logo:row.businessLogo,showLogo:true}:undefined);
 if(!row.signatureDrawing?.length)return {base64:Buffer.from(result.bytes).toString("base64")};
 const pdf=await PDFDocument.load(result.bytes);const page=pdf.addPage([612,792]);const font=await pdf.embedFont(StandardFonts.HelveticaBold);
 page.drawText("Handwritten signature mark",{x:45,y:730,font,size:19});
 page.drawText("Record #"+row.id+" / revision "+row.revision,{x:45,y:700,font,size:11});
 page.drawRectangle({x:45,y:450,width:522,height:200,borderColor:rgb(.7,.75,.8),borderWidth:1});
 for(const stroke of row.signatureDrawing)for(let i=1;i<stroke.length;i++){
   const [x0,y0]=stroke[i-1],[x1,y1]=stroke[i];page.drawLine({start:{x:45+x0*522,y:650-y0*200},end:{x:45+x1*522,y:650-y1*200},thickness:2,color:rgb(.05,.1,.2)});
 }
 return {base64:Buffer.from(await pdf.save()).toString("base64")};
}
export const waiversRouter=router({
 forms:protectedProcedure.query(async({ctx})=>{
  const db=await database();
  return db.select({id:waiverForms.id,title:waiverForms.title,organization:waiverForms.organization,active:waiverForms.active,publicToken:waiverForms.publicToken,revision:waiverForms.revision,validityDays:waiverForms.validityDays,retentionDays:waiverForms.retentionDays,signerPolicy:waiverForms.signerPolicy,updatedAt:waiverForms.updatedAt}).from(waiverForms).where(eq(waiverForms.ownerId,ctx.user.id)).orderBy(desc(waiverForms.updatedAt));
 }),
 form:protectedProcedure.input(idInput).query(async({ctx,input})=>{const db=await database();const [form]=await db.select().from(waiverForms).where(formOwner(input.id,ctx.user.id));if(!form)throw missing();return form;}),
 save:protectedProcedure.input(waiverFormInput.extend({id:z.number().int().positive().optional(),expectedRevision:z.number().int().positive().optional(),useBusinessLogo:z.boolean().optional()})).mutation(async({ctx,input})=>{
  const db=await database();const {id,expectedRevision,useBusinessLogo,...fields}=input;
  const currentLogo=useBusinessLogo===true?(await getBrandKit(ctx.user.id)).logo:null;
  if(!id){if(useBusinessLogo&&!currentLogo)throw new TRPCError({code:"BAD_REQUEST",message:"Upload a business logo in Brand & Seal Studio first."});const [result]=await db.insert(waiverForms).values({...fields,businessLogo:currentLogo,ownerId:ctx.user.id,publicToken:randomBytes(24).toString("hex")});return {id:result.insertId,revision:1};}
  return db.transaction(async tx=>{
   const [old]=await tx.select().from(waiverForms).where(formOwner(id,ctx.user.id)).for("update");
   if(!old)throw missing();
   if(expectedRevision!==old.revision)throw new TRPCError({code:"CONFLICT",message:"This form changed. Open it again before saving."});
   const logo=useBusinessLogo===undefined?old.businessLogo:useBusinessLogo?(currentLogo??old.businessLogo):null;
   if(useBusinessLogo&&!logo)throw new TRPCError({code:"BAD_REQUEST",message:"Upload a business logo in Brand & Seal Studio first."});
   const values={...fields,signerPolicy:fields.signerPolicy??old.signerPolicy??"either",businessLogo:logo};
   if(Object.entries(values).every(([key,value])=>old[key as keyof typeof values]===value))return {id,revision:old.revision};
   // Changes create a new revision and require the owner to republish. Old signatures remain immutable.
   await tx.update(waiverForms).set({...values,revision:old.revision+1,active:false}).where(formOwner(id,ctx.user.id));
   return {id,revision:old.revision+1};
  });
 }),
 publish:protectedProcedure.input(idInput.extend({active:z.boolean(),revision:z.number().int().positive(),reviewed:z.boolean().optional()})).mutation(async({ctx,input})=>{
  if(input.active&&!input.reviewed)throw new TRPCError({code:"BAD_REQUEST",message:"Review the waiver before publishing."});
  const db=await database();
  const [result]=await db.update(waiverForms).set({active:input.active}).where(and(formOwner(input.id,ctx.user.id),eq(waiverForms.revision,input.revision)));
  if(result.affectedRows===0){const [form]=await db.select().from(waiverForms).where(formOwner(input.id,ctx.user.id));if(!form||form.revision!==input.revision)throw missing();}
  return {success:true};
 }),
 lookup:protectedProcedure.input(z.object({search:z.string().trim().max(255).default(""),status:z.enum(["all","valid","expired","voided"]).default("all"),formId:z.number().int().positive().optional(),page:z.number().int().min(0).max(10000).default(0)})).query(async({ctx,input})=>{
  const db=await database();const now=new Date();
  const search=input.search?"%"+input.search.replace(/[\\%_]/g,c=>"\\"+c)+"%":undefined;
  const filter=and(eq(waiverRecords.ownerId,ctx.user.id),input.formId?eq(waiverRecords.formId,input.formId):undefined,search?or(like(waiverRecords.participant,search),like(waiverRecords.signer,search),like(waiverRecords.email,search)):undefined,input.status==="valid"?and(isNull(waiverRecords.voidedAt),gt(waiverRecords.expiresAt,now)):input.status==="expired"?and(isNull(waiverRecords.voidedAt),lte(waiverRecords.expiresAt,now)):input.status==="voided"?isNotNull(waiverRecords.voidedAt):undefined);
  const [total]=await db.select({count:count()}).from(waiverRecords).where(filter);
  const rows=await db.select({id:waiverRecords.id,formId:waiverRecords.formId,title:waiverRecords.title,participant:waiverRecords.participant,signer:waiverRecords.signer,email:waiverRecords.email,signedAt:waiverRecords.signedAt,expiresAt:waiverRecords.expiresAt,retainUntil:waiverRecords.retainUntil,voidedAt:waiverRecords.voidedAt}).from(waiverRecords).where(filter).orderBy(desc(waiverRecords.signedAt),desc(waiverRecords.id)).limit(50).offset(input.page*50);
  return {total:total.count,records:rows.map(row=>({...row,status:waiverStatus(row,now)}))};
 }),
 stats:protectedProcedure.query(async({ctx})=>{const db=await database();const now=new Date();const [stats]=await db.select({total:count(),valid:sql<number>`sum(case when ${waiverRecords.voidedAt} is null and ${waiverRecords.expiresAt} > ${now} then 1 else 0 end)`,expired:sql<number>`sum(case when ${waiverRecords.voidedAt} is null and ${waiverRecords.expiresAt} <= ${now} then 1 else 0 end)`}).from(waiverRecords).where(eq(waiverRecords.ownerId,ctx.user.id));return {total:stats.total,valid:Number(stats.valid??0),expired:Number(stats.expired??0)};}),
 record:protectedProcedure.input(idInput).query(async({ctx,input})=>{const db=await database();const [record]=await db.select().from(waiverRecords).where(recordOwner(input.id,ctx.user.id));if(!record)throw missing();return recordView(record);}),
 pdf:protectedProcedure.input(idInput).mutation(async({ctx,input})=>{const db=await database();const [record]=await db.select().from(waiverRecords).where(recordOwner(input.id,ctx.user.id));if(!record)throw missing();return receiptPdf(record);}),
 void:protectedProcedure.input(idInput).mutation(async({ctx,input})=>{const db=await database();const [record]=await db.select({id:waiverRecords.id}).from(waiverRecords).where(recordOwner(input.id,ctx.user.id));if(!record)throw missing();await db.update(waiverRecords).set({voidedAt:new Date()}).where(and(recordOwner(input.id,ctx.user.id),isNull(waiverRecords.voidedAt)));return {success:true};}),
 publicForm:publicProcedure.input(z.object({token:publicToken})).query(async({input,ctx})=>{ctx.res.setHeader("Cache-Control","no-store");const db=await database();const [form]=await db.select().from(waiverForms).where(and(eq(waiverForms.publicToken,input.token),eq(waiverForms.active,true)));if(!form)throw missing();return publicView(form);}),
 sign:publicProcedure.input(publicWaiverSigningInput).mutation(async({input,ctx})=>{
  ctx.res.setHeader("Cache-Control","no-store");limitSigning(ctx.req.ip||"unknown");const db=await database();const receiptHash=hash(input.token+":"+input.submissionId);
  return db.transaction(async tx=>{
   const [form]=await tx.select().from(waiverForms).where(eq(waiverForms.publicToken,input.token)).for("update");
   if(!form)throw missing();
   const [prior]=await tx.select({id:waiverRecords.id,formId:waiverRecords.formId}).from(waiverRecords).where(eq(waiverRecords.receiptHash,receiptHash));
   if(prior&&prior.formId===form.id)return {id:prior.id,receipt:input.token+":"+input.submissionId};
   if(!form.active)throw missing();
   if(form.revision!==input.revision)throw new TRPCError({code:"CONFLICT",message:"The waiver was updated. Reload and review the latest version before signing."});
   if(form.signerPolicy&&form.signerPolicy!=="either"&&form.signerPolicy!==input.signerType)throw new TRPCError({code:"BAD_REQUEST",message:form.signerPolicy==="guardian"?"This waiver must be signed by a parent or legal guardian.":"This waiver must be signed by the adult participant."});
   const signedAt=new Date(Math.floor(Date.now()/1000)*1000);
   const row={formId:form.id,ownerId:form.ownerId,receiptHash,revision:form.revision,title:form.title,body:form.body,organization:form.organization,businessLogo:form.businessLogo??null,participant:input.participant,signer:input.signer,email:input.email.toLowerCase(),signerType:input.signerType,signature:input.signature,signatureDrawing:input.signatureDrawing?.length?input.signatureDrawing:null,consent:WAIVER_CONSENT,signedAt,...waiverDates(signedAt,form.validityDays,form.retentionDays)};
   const [created]=await tx.insert(waiverRecords).values({...row,digest:waiverRecordDigest(row)});
   return {id:created.insertId,receipt:input.token+":"+input.submissionId};
  });
 }),
 receiptPdf:publicProcedure.input(z.object({receipt:z.string().regex(/^[a-f0-9]{48}:[a-f0-9-]{36}$/)})).mutation(async({input,ctx})=>{ctx.res.setHeader("Cache-Control","no-store");const db=await database();const [record]=await db.select().from(waiverRecords).where(eq(waiverRecords.receiptHash,hash(input.receipt)));if(!record||Date.now()-record.signedAt.getTime()>72*3600000)throw missing();return receiptPdf(record);}),
 receipt:publicProcedure.input(z.object({receipt:z.string().regex(/^[a-f0-9]{48}:[a-f0-9-]{36}$/)})).query(async({input,ctx})=>{ctx.res.setHeader("Cache-Control","no-store");const db=await database();const [record]=await db.select().from(waiverRecords).where(eq(waiverRecords.receiptHash,hash(input.receipt)));if(!record||Date.now()-record.signedAt.getTime()>72*3600000)throw missing();return recordView(record);}),
});
