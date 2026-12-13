import { workspaceActorName } from "./workspaceActor";
import { teamRouter } from "./team";
import { requestedWorkspaceOwner, requireWorkspaceRole, WORKSPACE_COOKIE } from "./teamAccess";
import { expressRouter } from "./expressDocuments";
import { kaiVoiceRouter } from "./kaiVoice";
import { waiversRouter } from "./waivers";
import { waiverPortalRouter } from "./waiverPortal";
import { adminRouter, feedbackRouter } from "./admin";
import { completionEmailStatus, queueExistingCompletion } from "./completionEmails";
import { completionDownloadAvailable } from "../shared/completionAccess";
import { draftSignersSchema, draftSignerOrderSchema } from "../shared/draftSigners";
import { sealPlacementsSchema } from "../shared/sealPlacement";
import { sealPageSupported } from "./sealPdf";
import { renderDraftLayoutPreview } from "./draftLayoutPreview";
import { brandKitRouter, getBrandKit } from "./brandKit";
import { payRouter,assertPaymentReadyForSend } from "./pay";
import { remindersRouter } from "./reminders";
import { studioRouter } from "./studio";
import { kaiRouter, eligibleForFreeKai } from "./kai";
import { kaiConciergeRouter } from "./kaiConcierge";
import { trialRemaining, TRIAL_SEND_LIMIT, TRIAL_RECIPIENT_LIMIT } from "../shared/trial";
import { workspaceRouter, assertWorkspaceSendingAllowed } from "./workspace";
import { z } from "zod";
import { PLAN_IDS, type PlanId } from "../shared/plans";
import { PDFDocument } from "pdf-lib";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router, workspaceProcedure, workspaceOwnerProcedure } from "./_core/trpc";
import {
  addRecipients,
  attachDocumentFile,
  completeSigningRequest,
  createGuidedDocument,
  createContact,
  countLifetimeSends,
  createDocument,
  createFromTemplate,
  getDocumentDetail,
  getDocumentSealLayout,
  getSigningRequest,
  listContacts,
  listDocumentsForOwner,
  listNotificationsForOwner,
  listTemplates,
  markAllNotificationsReadForOwner,
  markNotificationReadForOwner,
  resendDocument,
  saveTemplate,
  saveDocumentFields,
  sendDocument,
  setRecipientSignatureArtifact,
  updateDocumentStatus,
} from "./db";
import { storagePut, storageRead } from "./storage";
import { createFlowdocsCheckout, publicBillingEnabled, checkoutConfigured, billingFailureDetails } from "./stripe";
import { deliverSignatureRequests } from "./email";
import { isOwnerTestAccount } from "./ownerTest";
import { accountSubscriptionStatus, rememberSubscription, accountBillingPortal, savedSubscription } from "./subscriptions";

const documentId = z.object({ id: z.number().int().positive() });
const preparedField = z.object({ draftSignerOrder:draftSignerOrderSchema.optional(), fieldType: z.enum(["signature", "initials", "date", "text"]), label: z.string().min(1).max(255), isRequired: z.boolean(), page: z.number().int().positive(), x: z.number().int().nonnegative(), y: z.number().int().nonnegative(), width: z.number().int().positive(), height: z.number().int().positive() });
const recipientInput = z.object({ name: z.string().min(1), email: z.string().email(), signingOrder: z.number().int().positive() });

export const appRouter = router({
  system: systemRouter,
  waivers: waiversRouter,
  waiverPortal: waiverPortalRouter,
  admin: adminRouter,
  feedback: feedbackRouter,
  kai: kaiRouter,
  kaiConcierge: kaiConciergeRouter,
  kaiVoice: kaiVoiceRouter,
  studio: studioRouter,
  express: expressRouter,
  pay: payRouter,
  reminders: remindersRouter,
  workspace: workspaceRouter,
  brandKit: brandKitRouter,
  auth: router({
    me: publicProcedure.query(({ ctx }) => ctx.user ? { ...ctx.user, workspaceScopeId: requestedWorkspaceOwner(ctx.req, ctx.user.id) } : null),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      ctx.res.clearCookie(WORKSPACE_COOKIE, { ...cookieOptions, sameSite: "lax", maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  documents: router({
    list: workspaceProcedure.query(({ ctx }) => listDocumentsForOwner(ctx.user.id)),
    detail: workspaceProcedure.input(documentId).query(({ ctx, input }) => getDocumentDetail(ctx.user.id, input.id)),
    completionDelivery: workspaceProcedure.input(documentId).query(({ctx,input})=>completionEmailStatus(ctx.user.id,input.id)),
    sendCompletionCopies: workspaceProcedure.input(documentId).mutation(({ctx,input})=>queueExistingCompletion(ctx.user.id,input.id)),
    pageGeometry: workspaceProcedure.input(documentId).query(async ({ctx,input})=>{
      const detail=await getDocumentDetail(ctx.user.id,input.id);
      if(!detail?.document.fileKey) return [];
      const pdf=await PDFDocument.load(await storageRead(detail.document.fileKey));
      return pdf.getPages().map(page=>{const {width,height}=page.getSize();return {width,height,sealSupported:sealPageSupported(page)};});
    }),
    create: workspaceProcedure.input(z.object({ title: z.string().min(1).max(255), message: z.string().max(4000).optional(), intent: z.string().max(4000).optional(), firstRecipient: z.object({ name: z.string().min(1).max(255), email: z.string().email() }).optional() })).mutation(({ ctx, input }) => input.intent || input.firstRecipient ? createGuidedDocument({ ownerId: ctx.user.id, title: input.title, message: input.message, status: "draft", intent: input.intent, firstRecipient: input.firstRecipient }) : createDocument({ ownerId: ctx.user.id, title: input.title, message: input.message, status: "draft" })),
    attachFile: workspaceProcedure.input(documentId.extend({ fileName: z.string().min(1).max(255), mimeType: z.literal("application/pdf"), dataBase64: z.string().min(1).max(35_000_000) })).mutation(async ({ ctx, input }) => {
      const draft = await getDocumentDetail(ctx.user.id, input.id);
      if (!draft || draft.document.status !== "draft") throw new Error("Only draft documents can be edited");
      const bytes = Buffer.from(input.dataBase64, "base64");
      if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new Error("Upload a valid PDF file");
      if (bytes.byteLength > 20_000_000) throw new Error("PDF files must be smaller than 20 MB");
      let pageCount: number;
      try { pageCount = (await PDFDocument.load(bytes)).getPageCount(); } catch { throw new Error("Upload an unencrypted, valid PDF file"); }
      if (!pageCount || pageCount > 250) throw new Error("PDF must have between 1 and 250 pages");
      const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      // A replacement must never overwrite the previous source: it may have
      // been sent while this upload was in flight. The transaction below decides
      // whether this new, immutable object can still be attached to the draft.
      const stored = await storagePut(`${ctx.user.id}/documents/${input.id}/upload-${crypto.randomUUID()}-${safeName}`, bytes, input.mimeType);
      return attachDocumentFile(ctx.user.id, input.id, { fileKey: stored.key, fileUrl: stored.url, pageCount });
    }),
    sealLayout: workspaceProcedure.input(documentId).query(async({ctx,input})=>{
      const detail=await getDocumentDetail(ctx.user.id,input.id);
      if(!detail||detail.document.status!=="draft")return null;
      const layout=await getDocumentSealLayout(ctx.user.id,input.id);
      return layout?{brand:layout.brand,placements:layout.placements}:null;
    }),
    previewLayout: workspaceProcedure.input(documentId.extend({expectedFileKey:z.string().min(1).max(512),sealPlacements:sealPlacementsSchema})).mutation(async({ctx,input})=>{
      const detail=await getDocumentDetail(ctx.user.id,input.id);
      if(!detail||detail.document.status!=="draft"||!detail.document.fileKey)throw new Error("Only your saved drafts can be previewed.");
      if(detail.document.fileKey!==input.expectedFileKey)throw new Error("The PDF changed. Reload the design canvas before previewing.");
      const layout=await getDocumentSealLayout(ctx.user.id,input.id);
      const source=await storageRead(layout?.baseKey??detail.document.fileKey);
      const brand=layout?.brand??await getBrandKit(ctx.user.id);
      const bytes=await renderDraftLayoutPreview(source,brand,input.sealPlacements);
      return {base64:Buffer.from(bytes).toString("base64"),pageCount:detail.document.pageCount};
    }),
    fields: workspaceProcedure.input(documentId.extend({ fields: z.array(preparedField), sealPlacements:sealPlacementsSchema.optional(),expectedFileKey:z.string().max(512).optional(),draftSigners:draftSignersSchema.optional(),signingMode:z.enum(["parallel","sequential"]).optional() })).mutation(({ ctx, input }) => saveDocumentFields(ctx.user.id, input.id, input.fields,input.sealPlacements,input.expectedFileKey,input.draftSigners,input.signingMode)),
    recipients: workspaceProcedure.input(documentId.extend({ recipients: z.array(recipientInput).min(1) })).mutation(({ ctx, input }) => addRecipients(ctx.user.id, input.id, input.recipients)),
    send: workspaceProcedure.input(documentId.extend({ message: z.string().max(4000).optional(), recipients: z.array(recipientInput).min(1), fieldAssignments: z.array(z.object({ fieldId: z.number().int().positive(), signingOrder: z.number().int().positive() })), subscriptionSessionId: z.string().max(500).optional(), signingMode:z.enum(["parallel","sequential"]).default("parallel") })).mutation(async ({ ctx, input }) => {
      if (input.subscriptionSessionId) requireWorkspaceRole(ctx.workspace, "owner");
      await assertWorkspaceSendingAllowed(ctx.user.id);
      const paymentAccountId=await assertPaymentReadyForSend(ctx.user.id,input.id,input.recipients);
      let planId: PlanId | undefined;
      let introductory=false;
      if (!isOwnerTestAccount(ctx.user)) {
        const subscription = input.subscriptionSessionId
          ? await rememberSubscription(ctx.user.id, input.subscriptionSessionId)
          : await accountSubscriptionStatus(ctx.user.id);
        if (!subscription.active || !subscription.planId) {
          if(!eligibleForFreeKai(ctx.user)||await savedSubscription(ctx.user.id))throw new Error("An active FlowDocs subscription is required before sending documents");
          introductory=true;
        } else if (!subscription.legacy) planId = subscription.planId;
      }
      const detail = await sendDocument(ctx.user.id, input.id, input.message, input.recipients, input.fieldAssignments, planId, introductory,input.signingMode,paymentAccountId);
      if (!detail) throw new Error("Document not found");
      const delivery = await deliverSignatureRequests(detail.document, detail.recipients);
      return { ...detail, delivery };
    }),
    void: workspaceProcedure.input(documentId).mutation(({ ctx, input }) => updateDocumentStatus(ctx.user.id, input.id, "void", { actorName: workspaceActorName(ctx.user.id), eventType: "voided", detail: "Document voided" })),
    resend: workspaceProcedure.input(documentId).mutation(async ({ ctx, input }) => {
      await assertWorkspaceSendingAllowed(ctx.user.id);
      const detail = await resendDocument(ctx.user.id, input.id);
      if (!detail) throw new Error("Document not found");
      const delivery = await deliverSignatureRequests(detail.document, detail.recipients, true);
      return { ...detail, delivery };
    }),
  }),
  templates: router({
    list: workspaceProcedure.query(({ ctx }) => listTemplates(ctx.user.id)),
    create: workspaceProcedure.input(z.object({ name: z.string().min(1).max(255), description: z.string().max(4000).optional(), sourceDocumentId: z.number().int().positive().optional() })).mutation(({ ctx, input }) => saveTemplate(ctx.user.id, input)),
    use: workspaceProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ ctx, input }) => createFromTemplate(ctx.user.id, input.id)),
  }),
  contacts: router({
    list: workspaceProcedure.query(({ ctx }) => listContacts(ctx.user.id)),
    create: workspaceProcedure.input(z.object({ name: z.string().min(1).max(255), email: z.string().email(), company: z.string().max(255).optional() })).mutation(({ ctx, input }) => createContact(ctx.user.id, input)),
  }),
  team: teamRouter,
  notifications: router({
    list: workspaceProcedure.query(({ ctx }) => listNotificationsForOwner(ctx.user.id)),
    markRead: workspaceProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ ctx, input }) => markNotificationReadForOwner(ctx.user.id, input.id)),
    markAllRead: workspaceProcedure.mutation(({ ctx }) => markAllNotificationsReadForOwner(ctx.user.id)),
  }),
  subscriptions: router({
    checkout: workspaceOwnerProcedure.input(z.object({ documentId: z.number().int().positive().optional(), planId: z.enum(PLAN_IDS).default("professional") })).mutation(async ({ ctx, input }) => {
      if (!publicBillingEnabled() && !(isOwnerTestAccount(ctx.user) && checkoutConfigured())) throw new Error("Public subscriptions are not yet open");
      const current = await accountSubscriptionStatus(ctx.user.id);
      if (current.active) throw new Error("You already have an active subscription");
      try { return await createFlowdocsCheckout({ userId: ctx.user.id, email: ctx.user.email, name: ctx.user.name, origin: ctx.req.headers.origin, documentId: input.documentId, planId: input.planId }); } catch (error) { console.error("[Stripe] Checkout failed", billingFailureDetails(error)); throw new Error("Checkout is temporarily unavailable. Please contact support before retrying."); }
    }),
    trial: workspaceProcedure.query(async({ctx})=>{
      const eligible=eligibleForFreeKai(ctx.user)&&!await savedSubscription(ctx.user.id);
      return {eligible,limit:TRIAL_SEND_LIMIT,remaining:eligible?trialRemaining(await countLifetimeSends(ctx.user.id)):0,recipients:TRIAL_RECIPIENT_LIMIT};
    }),
    ownerTest: workspaceProcedure.query(({ ctx }) => isOwnerTestAccount(ctx.user)),
    status: workspaceProcedure.query(async ({ ctx }) => {
      const status = await accountSubscriptionStatus(ctx.user.id);
      if (ctx.workspace.role === "owner") return status;
      return { active: status.active, planId: status.planId, legacy: status.legacy, usage: status.usage, hasBillingAccount: false };
    }),
    billingEnabled: publicProcedure.query(({ctx}) => publicBillingEnabled() || (!!ctx.user && isOwnerTestAccount(ctx.user) && checkoutConfigured())),
    portal: workspaceOwnerProcedure.mutation(({ ctx }) => accountBillingPortal(ctx.user.id, ctx.req.headers.origin)),
    session: workspaceOwnerProcedure.input(z.object({ sessionId: z.string().min(8) })).query(async ({ ctx, input }) => { try { return await rememberSubscription(ctx.user.id, input.sessionId); } catch (error) { console.error("[Stripe] Subscription verification failed", billingFailureDetails(error)); throw new Error("Subscription verification is temporarily unavailable. Do not pay again."); } }),
  }),
  signing: router({
    get: publicProcedure.input(z.object({ token: z.string().min(16).max(64) })).query(async ({ input }) => {
      const request = await getSigningRequest(input.token);
      if(!request||!["pending","completed"].includes(request.document.status))return null;
      if(request.document.status==="completed"&&!completionDownloadAvailable(request.document.completedAt)){
        // Do not return the expired document's original/signed storage descriptors or signature values.
        return {...request,document:{...request.document,fileKey:null,fileUrl:null,completionKey:null,completionUrl:null},recipient:{...request.recipient,signatureKey:null,signatureUrl:null},fields:[]};
      }
      return request;
    }),
    uploadSignature: publicProcedure.input(z.object({ token: z.string().min(16).max(64), fileName: z.string().min(1).max(255), mimeType: z.enum(["image/png", "image/jpeg"]), dataBase64: z.string().min(1).max(10_000_000) })).mutation(async ({ input }) => {
      const request = await getSigningRequest(input.token);
      if (!request || request.document.status !== "pending" || request.recipient.status === "signed") throw new Error("Signing request not active");
      const bytes = Buffer.from(input.dataBase64, "base64");
      if (bytes.byteLength > 5_000_000) throw new Error("Signature images must be smaller than 5 MB");
      try { const pdf = await PDFDocument.create(); if (input.mimeType === "image/png") await pdf.embedPng(bytes); else await pdf.embedJpg(bytes); } catch { throw new Error("Upload a valid PNG or JPG image"); }
      const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      const stored = await storagePut(`${request.document.ownerId}/signatures/${request.recipient.id}/${safeName}`, bytes, input.mimeType);
      await setRecipientSignatureArtifact(input.token, stored);
      return stored;
    }),
    complete: publicProcedure.input(z.object({ token: z.string().min(16).max(64), signatureValue: z.string().min(1).max(500), consent: z.literal(true), useImage: z.boolean().optional(), fieldValues: z.array(z.object({ id: z.number().int().positive(), value: z.string().max(4000) })) })).mutation(({ input }) => completeSigningRequest(input.token, input.signatureValue, input.fieldValues, input.useImage)),
  }),
});

export type AppRouter = typeof appRouter;
