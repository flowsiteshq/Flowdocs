import { workspaceActorName } from "./workspaceActor";
import {kaiSignersSchema} from "../shared/kaiSigning";
import {draftSignersSchema} from "../shared/draftSigners";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { randomUUID } from "node:crypto";
import { documents, documentStudioDrafts, documentEvents, documentFields, documentRecipients, documentSealLayouts, payRequests } from "../drizzle/schema";
import { createDocument, getDb, getDocumentDetail } from "./db";
import { storagePut } from "./storage";
import { workspaceProcedure as protectedProcedure, router } from "./_core/trpc";
import { getBrandKit } from "./brandKit";
import { templateFillSchema, renderTemplateFill, remainingTemplateMarkers, missingTemplateAnswers } from "../shared/studioTemplateFill";
import { buildStudioPdf } from "./studioPdf";
import { findExpressPlaceholders } from "../shared/expressDocuments";

export const studioInput=z.object({id:z.number().int().positive().optional(),title:z.string().trim().min(1).max(255),body:z.string().trim().min(1).max(60_000),templateFill:templateFillSchema.nullish(),prepare:z.boolean().optional(),suggestedSigners:draftSignersSchema.optional(),quickSigners:kaiSignersSchema.optional(),expectedFileKey:z.string().max(512).nullable().optional()}).refine(v=>!v.quickSigners||v.prepare===true,"Quick signing requires explicit signature preparation.").refine(v=>Buffer.byteLength(v.body,"utf8")<=60000,"Document text exceeds 60 KB.");
export const studioRouter=router({
  preview:protectedProcedure.input(studioInput).mutation(async({ctx,input})=>{
    const pdf=await buildStudioPdf(input.title,input.body,await getBrandKit(ctx.user.id));
    return {base64:Buffer.from(pdf.bytes).toString("base64"),pageCount:pdf.pageCount};
  }),
  detail:protectedProcedure.input(z.object({id:z.number().int().positive()})).query(async({ctx,input})=>{
    const db=await getDb();if(!db)throw new Error("Workspace unavailable");
    const detail=await getDocumentDetail(ctx.user.id,input.id);
    if(!detail||detail.document.status!=="draft")throw new TRPCError({code:"NOT_FOUND",message:"Draft not found"});
    const [studio]=await db.select().from(documentStudioDrafts).where(and(eq(documentStudioDrafts.ownerId,ctx.user.id),eq(documentStudioDrafts.documentId,input.id))).limit(1);
    return {title:detail.document.title,body:studio?.body??"",templateFill:studio?.templateFill??null,editable:!!studio&&!!detail.document.fileKey?.includes("/studio-"),hasPdf:!!detail.document.fileKey,fieldCount:detail.fields.length};
  }),
  save:protectedProcedure.input(studioInput).mutation(async({ctx,input})=>{
    const db=await getDb();if(!db)throw new Error("Workspace unavailable");
    const ownerId=ctx.user.id;
    if(input.templateFill?.mode==="guided"&&renderTemplateFill(input.templateFill).trim()!==input.body)throw new TRPCError({code:"BAD_REQUEST",message:"Template answers do not match the document."});
    if(input.prepare&&(findExpressPlaceholders(input.body).length||remainingTemplateMarkers(input.body,input.templateFill?.templateId).length||(input.templateFill?.mode==="guided"&&missingTemplateAnswers(input.templateFill).length)))throw new TRPCError({code:"BAD_REQUEST",message:"Complete all document placeholders before preparing signatures."});
    if(input.id){
      const existing=await getDocumentDetail(ownerId,input.id);
      if(!existing||existing.document.status!=="draft")throw new TRPCError({code:"NOT_FOUND",message:"Draft not found"});
      if(input.expectedFileKey!==undefined&&existing.document.fileKey!==input.expectedFileKey)throw new TRPCError({code:"CONFLICT",message:"This document changed in another tab. Reopen it before preparing signatures."});
      if(existing.document.fileKey){const [prior]=await db.select().from(documentStudioDrafts).where(and(eq(documentStudioDrafts.ownerId,ownerId),eq(documentStudioDrafts.documentId,input.id))).limit(1);if(!prior||!existing.document.fileKey.includes("/studio-"))throw new TRPCError({code:"BAD_REQUEST",message:"This draft contains an uploaded PDF. Create a new Studio draft instead."});
        // Persist review metadata when text is unchanged without invalidating signing fields or the PDF.
        if(!input.quickSigners&&prior.body===input.body&&existing.document.title===input.title){
          return await db.transaction(async tx=>{
            const [current]=await tx.select().from(documents).where(and(eq(documents.ownerId,ownerId),eq(documents.id,input.id!))).for("update");
            const [storedDraft]=await tx.select().from(documentStudioDrafts).where(and(eq(documentStudioDrafts.ownerId,ownerId),eq(documentStudioDrafts.documentId,input.id!))).limit(1);
            if(!current||current.status!=="draft"||current.title!==input.title||storedDraft?.body!==input.body||current.fileKey!==existing.document.fileKey)throw new TRPCError({code:"CONFLICT",message:"The draft changed. Reopen it before saving."});
            await tx.update(documentStudioDrafts).set({templateFill:input.templateFill??null}).where(and(eq(documentStudioDrafts.ownerId,ownerId),eq(documentStudioDrafts.documentId,input.id!)));
            return {id:input.id!,pageCount:current.pageCount,url:current.fileUrl??""};
          });
        }
      }
    }
    const brand=await getBrandKit(ownerId);
    const pdf=await buildStudioPdf(input.title,input.body,brand,input.quickSigners?.map(r=>r.name));
    const id=input.id??(await createDocument({ownerId,title:input.title,status:"draft"}))?.id;
    if(!id)throw new Error("Unable to create draft");
    const stored=await storagePut(`${ownerId}/documents/${id}/studio-${randomUUID()}.pdf`,Buffer.from(pdf.bytes),"application/pdf");
    const base=pdf.baseBytes?await storagePut(`${ownerId}/documents/${id}/studio-base-${randomUUID()}.pdf`,pdf.baseBytes,"application/pdf"):undefined;
    await db.transaction(async tx=>{
      const [doc]=await tx.select().from(documents).where(and(eq(documents.ownerId,ownerId),eq(documents.id,id))).for("update");
      if(!doc||doc.status!=="draft")throw new TRPCError({code:"CONFLICT",message:"Draft is no longer editable."});
      if(input.expectedFileKey!==undefined&&doc.fileKey!==input.expectedFileKey)throw new TRPCError({code:"CONFLICT",message:"This document changed during preparation. Reopen it before continuing."});
      const [old]=await tx.select().from(documentStudioDrafts).where(and(eq(documentStudioDrafts.ownerId,ownerId),eq(documentStudioDrafts.documentId,id))).limit(1);
      if(doc.fileKey&&(!old||!doc.fileKey.includes("/studio-")))throw new TRPCError({code:"CONFLICT",message:"An uploaded PDF is already attached."});
      // Studio content revisions must be prepared again, so signatures never land on an outdated layout.
      await tx.delete(documentFields).where(eq(documentFields.documentId,id));
      await tx.delete(documentSealLayouts).where(eq(documentSealLayouts.documentId,id));
      if(base&&pdf.sealPlacement)await tx.insert(documentSealLayouts).values({documentId:id,ownerId,baseKey:base.key,baseUrl:base.url,brand,placements:[pdf.sealPlacement]});
      // A changed agreement needs a fresh review of any separately configured payment terms.
      await tx.update(payRequests).set({enabled:false,stripeAccountId:null}).where(and(eq(payRequests.documentId,id),eq(payRequests.ownerId,ownerId)));
      await tx.insert(documentStudioDrafts).values({documentId:id,ownerId,body:input.body,templateFill:input.templateFill??null}).onDuplicateKeyUpdate({set:{body:input.body,templateFill:input.templateFill??null}});
      await tx.update(documents).set({title:input.title,fileKey:stored.key,fileUrl:stored.url,pageCount:pdf.pageCount,...(!input.id&&input.suggestedSigners?{draftSigners:input.suggestedSigners}:{})}).where(and(eq(documents.id,id),eq(documents.ownerId,ownerId)));
      if(input.quickSigners){
        // Only unsent drafts reach this locked transaction. Replace their route
        // atomically so continuing the same Kai task never duplicates recipients.
        await tx.delete(documentRecipients).where(eq(documentRecipients.documentId,id));
        await tx.insert(documentRecipients).values(input.quickSigners.map((r,i)=>({...r,documentId:id,signingOrder:i+1,signingToken:randomUUID().replace(/-/g,"")})));
        await tx.insert(documentFields).values(pdf.signingFields.map(f=>({...f,documentId:id})));
        await tx.update(documents).set({draftSigners:input.quickSigners.map(r=>({role:r.name.slice(0,60)})),signingMode:"parallel"}).where(eq(documents.id,id));
      }
      await tx.insert(documentEvents).values({documentId:id,actorName:workspaceActorName(ownerId),eventType:"file_uploaded",detail:input.quickSigners?"Kai prepared signature and date fields for review; not sent.":"Document Studio PDF generated; signing fields need preparation."});
    });
    return {id,pageCount:pdf.pageCount,url:stored.url};
  }),
});
