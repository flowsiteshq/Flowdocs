import { and, eq, lte, lt, asc } from "drizzle-orm";
import { z } from "zod";
import { documents, documentReminders, documentEvents, workspacePreferences } from "../drizzle/schema";
import { getDb, getDocumentDetail } from "./db";
import { deliverSignatureRequests } from "./email";
import { deliverableRecipients } from "../shared/flowdocs";
import { REMINDER_LIMIT,nextReminderAt } from "../shared/reminders";
import { workspaceProcedure as protectedProcedure, router } from "./_core/trpc";
import { TRPCError } from "@trpc/server";

const idInput=z.object({id:z.number().int().positive()});
export const remindersRouter=router({
  status:protectedProcedure.input(idInput).query(async({ctx,input})=>{
    const db=await getDb();if(!db)throw new Error("Workspace unavailable");
    const [doc]=await db.select({id:documents.id,status:documents.status}).from(documents).where(and(eq(documents.ownerId,ctx.user.id),eq(documents.id,input.id))).limit(1);
    if(!doc)throw new TRPCError({code:"NOT_FOUND"});
    const [row]=await db.select().from(documentReminders).where(and(eq(documentReminders.ownerId,ctx.user.id),eq(documentReminders.documentId,input.id))).limit(1);
    return {enabled:doc.status==="pending"&&!!row?.enabled,attempts:row?.attempts??0,nextAt:doc.status==="pending"&&row?.enabled?row.nextAt:null};
  }),
  configure:protectedProcedure.input(idInput.extend({enabled:z.boolean()})).mutation(async({ctx,input})=>{
    const db=await getDb();if(!db)throw new Error("Workspace unavailable");
    if(input.enabled&&(!process.env.RESEND_API_KEY||!process.env.FLOWDOCS_FROM_EMAIL||!process.env.FLOWDOCS_PUBLIC_URL))throw new Error("Email reminders are not configured.");
    await db.transaction(async tx=>{
      const [doc]=await tx.select().from(documents).where(and(eq(documents.ownerId,ctx.user.id),eq(documents.id,input.id))).for("update");
      if(!doc||doc.status!=="pending")throw new TRPCError({code:"BAD_REQUEST",message:"Only pending documents can schedule reminders."});
      const [row]=await tx.select().from(documentReminders).where(and(eq(documentReminders.ownerId,ctx.user.id),eq(documentReminders.documentId,input.id))).for("update");
      if(input.enabled&&row&&row.attempts>=REMINDER_LIMIT)throw new Error("This document has reached its reminder limit.");
      if(row?.enabled===input.enabled)return;
      const changes={enabled:input.enabled,nextAt:input.enabled?nextReminderAt():null};
      await tx.insert(documentReminders).values({documentId:input.id,ownerId:ctx.user.id,...changes}).onDuplicateKeyUpdate({set:changes});
    });
    return {success:true};
  })
});
let processing=false;
export async function processDueReminders(){
  if(processing||!process.env.RESEND_API_KEY||!process.env.FLOWDOCS_FROM_EMAIL||!process.env.FLOWDOCS_PUBLIC_URL)return;
  processing=true;
  try {
    const db=await getDb();if(!db)return;
    const due=await db.select().from(documentReminders).where(and(eq(documentReminders.enabled,true),lte(documentReminders.nextAt,new Date()),lt(documentReminders.attempts,REMINDER_LIMIT))).orderBy(asc(documentReminders.nextAt)).limit(25);
    for(const row of due){
      const claimed=await db.transaction(async tx=>{
        const [doc]=await tx.select().from(documents).where(and(eq(documents.id,row.documentId),eq(documents.ownerId,row.ownerId))).for("update");
        const [current]=await tx.select().from(documentReminders).where(and(eq(documentReminders.documentId,row.documentId),eq(documentReminders.ownerId,row.ownerId))).for("update");
        if(!current?.enabled||!current.nextAt||current.nextAt>new Date()||current.attempts>=REMINDER_LIMIT)return false;
        if(!doc||doc.status!=="pending"){await tx.update(documentReminders).set({enabled:false,nextAt:null}).where(eq(documentReminders.documentId,row.documentId));return false;}
        const [prefs]=await tx.select().from(workspacePreferences).where(eq(workspacePreferences.userId,row.ownerId)).limit(1);
        if(prefs?.sendingPaused){await tx.update(documentReminders).set({nextAt:nextReminderAt()}).where(eq(documentReminders.documentId,row.documentId));return false;}
        const attempt=current.attempts+1;
        // Claim before delivery to prevent duplicate messages across workers/restarts.
        await tx.update(documentReminders).set({attempts:attempt,enabled:attempt<REMINDER_LIMIT,nextAt:attempt<REMINDER_LIMIT?nextReminderAt():null}).where(eq(documentReminders.documentId,row.documentId));
        return true;
      });
      if(!claimed)continue;
      try{
        const detail=await getDocumentDetail(row.ownerId,row.documentId);
        const [prefs]=await db.select().from(workspacePreferences).where(eq(workspacePreferences.userId,row.ownerId)).limit(1);
        if(!detail||detail.document.status!=="pending"||prefs?.sendingPaused||!deliverableRecipients(detail.recipients,detail.document.signingMode).length)continue;
        const result=await deliverSignatureRequests(detail.document,detail.recipients,true);
        await db.insert(documentEvents).values({documentId:row.documentId,actorName:"FlowDocs",eventType:"reminder_sent",detail:`Scheduled reminder: ${result.sent} accepted for email delivery, ${result.failed} unconfirmed.`});
      }catch{console.warn("Scheduled reminder delivery failed",{documentId:row.documentId})}
    }
  }catch{console.warn("Reminder scheduler could not complete its check")}finally{processing=false}
}
export function startReminderScheduler(){
  if(process.env.NODE_ENV!=="production")return;
  const timer=setInterval(()=>void processDueReminders(),15*60*1000);
  timer.unref();
  void processDueReminders();
}
