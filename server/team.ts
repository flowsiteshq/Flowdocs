import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { teamMembers, users, workspacePreferences, type User } from "../drizzle/schema";
import { verifiedAccountEmail } from "../shared/completionAccess";
import { defaultWorkspacePreferences } from "../shared/workspacePreferences";
import { getDb } from "./db";
import { sendTransactionalEmail, transactionalEmailConfigured } from "./completionEmails";
import { protectedProcedure, publicProcedure, router, workspaceOwnerProcedure, workspaceProcedure } from "./_core/trpc";
import { getSessionCookieOptions } from "./_core/cookies";
import { requestedWorkspaceOwner, resolveWorkspaceAccess, WORKSPACE_COOKIE } from "./teamAccess";

export const TEAM_INVITATION_MS = 7 * 24 * 60 * 60 * 1000;
const tokenInput = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) });
const memberInput = z.object({ id: z.number().int().positive() });
const inviteInput = z.object({ name: z.string().trim().min(1).max(255), email: z.string().trim().email().max(320).transform(value => value.toLowerCase()), role: z.enum(["admin", "member"]) });
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const unavailable = () => new TRPCError({ code: "NOT_FOUND", message: "This invitation is invalid, expired or already used. Ask the workspace owner for a new invitation." });
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]!));
type Member = typeof teamMembers.$inferSelect;
type DB = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type TX = Parameters<Parameters<DB["transaction"]>[0]>[0];

function safeMember(member: Member) {
  return { id: member.id, name: member.name, email: member.email, role: member.role, inviteStatus: member.userId && member.acceptedAt ? member.inviteStatus : "invited" as const, inviteExpiresAt: member.inviteExpiresAt, invitedAt: member.invitedAt, acceptedAt: member.acceptedAt, revokedAt: member.revokedAt, deliveryStatus: member.deliveryStatus, createdAt: member.createdAt };
}
async function requiredDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Your team is temporarily unavailable." });
  return db;
}
async function lockOwner(tx: TX, ownerId: number) {
  const [owner] = await tx.select().from(users).where(eq(users.id, ownerId)).for("update");
  if (!owner) throw new TRPCError({ code: "NOT_FOUND", message: "Workspace not found." });
  return owner;
}
async function workspaceName(db: DB | TX, ownerId: number) {
  const [preferences] = await db.select().from(workspacePreferences).where(eq(workspacePreferences.userId, ownerId)).limit(1);
  return preferences?.workspaceName || defaultWorkspacePreferences.workspaceName;
}
export function assertInvitationAcceptable(member: Pick<Member, "inviteStatus" | "inviteExpiresAt" | "revokedAt" | "email" | "ownerId"> | undefined, actor: User, now = new Date()) {
  if (!member || member.inviteStatus !== "invited" || member.revokedAt || !member.inviteExpiresAt || member.inviteExpiresAt <= now) throw unavailable();
  const email = verifiedAccountEmail(actor);
  if (!email || email !== member.email.trim().toLowerCase()) throw new TRPCError({ code: "FORBIDDEN", message: "Sign in with the verified Google account for the email address that received this invitation." });
  if (actor.id === member.ownerId) throw new TRPCError({ code: "BAD_REQUEST", message: "You already own this workspace." });
}
export function teamInvitationCopy(input: { name: string; workspaceName: string; ownerName: string; role: "admin" | "member"; url: string }) {
  const permissions = input.role === "admin" ? "create and manage documents, contacts and waivers, and update workspace profile and branding" : "create and manage documents, contacts and waivers";
  return {
    subject: `Invitation to ${input.workspaceName} on FlowDocs`,
    text: `Hello ${input.name},\n\n${input.ownerName} invited you to ${input.workspaceName} as a workspace ${input.role}.\n\nYou can ${permissions}. Billing, payment-account setup and team access remain controlled by the owner.\n\nReview and accept: ${input.url}\n\nSign in with the verified Google account for this email address. This invitation expires in 7 days and can be used once. If you were not expecting it, you can ignore it.\n\nFlowDocs`,
    html: `<main style="max-width:600px;margin:24px auto;padding:28px;font:16px/1.6 Arial,sans-serif;color:#142840"><h1>You’re invited to ${escapeHtml(input.workspaceName)}</h1><p>Hello ${escapeHtml(input.name)},</p><p>${escapeHtml(input.ownerName)} invited you as a workspace <strong>${input.role}</strong>.</p><p>You can ${permissions}. Billing, payment-account setup and team access remain controlled by the owner.</p><p><a href="${escapeHtml(input.url)}" style="display:inline-block;padding:14px 22px;background:#145de2;color:#fff;border-radius:8px;text-decoration:none">Review invitation</a></p><p>Sign in with the verified Google account for this email address. This invitation expires in 7 days and can be used once. If you were not expecting it, you can ignore it.</p><p>FlowDocs</p></main>`,
  };
}

export async function createTeamInvitation(owner: User, input: z.infer<typeof inviteInput>, resendId?: number) {
  const db = await requiredDb();
  const email = input.email.trim().toLowerCase();
  if (owner.email?.trim().toLowerCase() === email) throw new TRPCError({ code: "BAD_REQUEST", message: "This email already belongs to the workspace owner." });
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const now = new Date();
  const row = await db.transaction(async tx => {
    await lockOwner(tx, owner.id);
    const existing = await tx.select().from(teamMembers).where(and(eq(teamMembers.ownerId, owner.id), ...(resendId ? [eq(teamMembers.id, resendId)] : [eq(teamMembers.email, email)]))).orderBy(desc(teamMembers.id)).for("update");
    const current = existing[0];
    if (resendId && !current) throw new TRPCError({ code: "NOT_FOUND", message: "Team member not found." });
    if (current?.inviteStatus === "active" && current.userId && current.acceptedAt && !current.revokedAt) throw new TRPCError({ code: "CONFLICT", message: "This person is already an active member." });
    if (current?.invitedAt && now.getTime() - current.invitedAt.getTime() < 30_000) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Wait 30 seconds before sending another invitation." });
    if (!current) {
      const all = await tx.select({ id: teamMembers.id }).from(teamMembers).where(and(eq(teamMembers.ownerId, owner.id), isNull(teamMembers.revokedAt)));
      if (all.length >= 100) throw new TRPCError({ code: "BAD_REQUEST", message: "This workspace has reached its 100-member limit. Remove unused invitations first." });
    }
    const values = { name: input.name, email, role: input.role, userId: null, inviteStatus: "invited" as const, inviteTokenHash: tokenHash, inviteExpiresAt: new Date(now.getTime() + TEAM_INVITATION_MS), invitedAt: now, acceptedAt: null, revokedAt: null, deliveryStatus: transactionalEmailConfigured() ? "pending" as const : "manual" as const };
    let id = current?.id;
    if (id) await tx.update(teamMembers).set(values).where(and(eq(teamMembers.id, id), eq(teamMembers.ownerId, owner.id)));
    else { const [created] = await tx.insert(teamMembers).values({ ownerId: owner.id, ...values }); id = created.insertId; }
    return { id, ...values, workspaceName: await workspaceName(tx, owner.id) };
  });
  const base = process.env.FLOWDOCS_PUBLIC_URL;
  const inviteUrl = base ? new URL(`/team/invite/${token}`, base).href : `/team/invite/${token}`;
  let deliveryStatus: "sent" | "failed" | "manual" = "manual";
  if (transactionalEmailConfigured()) {
    const copy = teamInvitationCopy({ name: row.name, workspaceName: row.workspaceName, ownerName: owner.name || "The workspace owner", role: row.role, url: inviteUrl });
    const delivery = await sendTransactionalEmail(row.email, copy.subject, copy.text, `flowdocs-team-${row.id}-${tokenHash.slice(0, 20)}`, copy.html);
    deliveryStatus = delivery.ok ? "sent" : "failed";
    // A concurrent revoke/resend must not have its new state overwritten.
    await db.update(teamMembers).set({ deliveryStatus }).where(and(eq(teamMembers.id, row.id), eq(teamMembers.inviteTokenHash, tokenHash)));
  }
  return { id: row.id, name: row.name, email: row.email, role: row.role, deliveryStatus, inviteExpiresAt: row.inviteExpiresAt, inviteUrl };
}

export async function acceptTeamInvitation(actor: User, token: string) {
  const db = await requiredDb();
  const tokenHash = hashToken(token);
  const [candidate] = await db.select().from(teamMembers).where(eq(teamMembers.inviteTokenHash, tokenHash)).limit(1);
  assertInvitationAcceptable(candidate, actor);
  return db.transaction(async tx => {
    await lockOwner(tx, candidate.ownerId);
    const [member] = await tx.select().from(teamMembers).where(and(eq(teamMembers.id, candidate.id), eq(teamMembers.inviteTokenHash, tokenHash))).for("update");
    assertInvitationAcceptable(member, actor);
    const alreadyActive = await tx.select({ id: teamMembers.id }).from(teamMembers).where(and(eq(teamMembers.ownerId, member.ownerId), eq(teamMembers.userId, actor.id), eq(teamMembers.inviteStatus, "active"), isNull(teamMembers.revokedAt))).limit(1);
    if (alreadyActive.length) throw new TRPCError({ code: "CONFLICT", message: "You already belong to this workspace. Open it from the workspace menu." });
    await tx.update(teamMembers).set({ userId: actor.id, inviteStatus: "active", acceptedAt: new Date(), inviteTokenHash: null }).where(eq(teamMembers.id, member.id));
    return { ownerId: member.ownerId, workspaceName: await workspaceName(tx, member.ownerId) };
  });
}

export const teamRouter = router({
  current: workspaceProcedure.query(({ ctx }) => ({ ownerId: ctx.workspace.ownerId, role: ctx.workspace.role, ownerName: ctx.workspace.owner.name, canManageTeam: ctx.workspace.role === "owner", canManageSettings: ctx.workspace.role !== "member" })),
  workspaces: protectedProcedure.query(async ({ ctx }) => {
    const db = await requiredDb();
    const memberships = await db.select().from(teamMembers).where(and(eq(teamMembers.userId, ctx.user.id), eq(teamMembers.inviteStatus, "active"), isNull(teamMembers.revokedAt))).orderBy(asc(teamMembers.id));
    const choices = [{ ownerId: ctx.user.id, name: await workspaceName(db, ctx.user.id), role: "owner" as "owner" | "admin" | "member" }];
    for (const member of memberships) if (member.acceptedAt && !choices.some(choice => choice.ownerId === member.ownerId)) choices.push({ ownerId: member.ownerId, name: await workspaceName(db, member.ownerId), role: member.role as "admin" | "member" });
    return { selectedOwnerId: requestedWorkspaceOwner(ctx.req, ctx.user.id), choices };
  }),
  selectWorkspace: protectedProcedure.input(z.object({ ownerId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    await resolveWorkspaceAccess(ctx.user, input.ownerId);
    ctx.res.cookie(WORKSPACE_COOKIE, `${ctx.user.id}:${input.ownerId}`, { ...getSessionCookieOptions(ctx.req), sameSite: "lax", maxAge: 30 * 24 * 60 * 60 * 1000 });
    return { ownerId: input.ownerId, actorId: ctx.user.id };
  }),
  list: workspaceProcedure.query(async ({ ctx }) => {
    const db = await requiredDb();
    const rows = await db.select().from(teamMembers).where(eq(teamMembers.ownerId, ctx.user.id)).orderBy(asc(teamMembers.createdAt));
    return rows.map(safeMember);
  }),
  invite: workspaceOwnerProcedure.input(inviteInput).mutation(({ ctx, input }) => createTeamInvitation(ctx.user, input)),
  resend: workspaceOwnerProcedure.input(memberInput).mutation(async ({ ctx, input }) => {
    const db = await requiredDb();
    const [member] = await db.select().from(teamMembers).where(and(eq(teamMembers.ownerId, ctx.user.id), eq(teamMembers.id, input.id))).limit(1);
    if (!member || member.role === "owner") throw new TRPCError({ code: "NOT_FOUND", message: "Team invitation not found." });
    return createTeamInvitation(ctx.user, { name: member.name, email: member.email, role: member.role }, member.id);
  }),
  revoke: workspaceOwnerProcedure.input(memberInput).mutation(async ({ ctx, input }) => {
    const db = await requiredDb();
    return db.transaction(async tx => {
      await lockOwner(tx, ctx.user.id);
      const [member] = await tx.select().from(teamMembers).where(and(eq(teamMembers.ownerId, ctx.user.id), eq(teamMembers.id, input.id))).for("update");
      if (!member || member.role === "owner") throw new TRPCError({ code: "NOT_FOUND", message: "Team member not found." });
      await tx.update(teamMembers).set({ revokedAt: new Date(), inviteTokenHash: null }).where(eq(teamMembers.id, member.id));
      return { revoked: true };
    });
  }),
  updateRole: workspaceOwnerProcedure.input(memberInput.extend({ role: z.enum(["admin", "member"]) })).mutation(async ({ ctx, input }) => {
    const db = await requiredDb();
    return db.transaction(async tx => {
      await lockOwner(tx, ctx.user.id);
      const [member] = await tx.select().from(teamMembers).where(and(eq(teamMembers.ownerId, ctx.user.id), eq(teamMembers.id, input.id))).for("update");
      if (!member || member.role === "owner" || member.revokedAt) throw new TRPCError({ code: "NOT_FOUND", message: "Team member not found." });
      await tx.update(teamMembers).set({ role: input.role }).where(eq(teamMembers.id, member.id));
      return { updated: true };
    });
  }),
  preview: publicProcedure.input(tokenInput).query(async ({ input }) => {
    const db = await requiredDb();
    const [member] = await db.select().from(teamMembers).where(eq(teamMembers.inviteTokenHash, hashToken(input.token))).limit(1);
    if (!member || member.inviteStatus !== "invited" || member.revokedAt || !member.inviteExpiresAt || member.inviteExpiresAt <= new Date()) throw unavailable();
    return { workspaceName: await workspaceName(db, member.ownerId), email: member.email.replace(/^(.{1,2})[^@]*@/, "$1…@"), role: member.role, expiresAt: member.inviteExpiresAt };
  }),
  accept: protectedProcedure.input(tokenInput).mutation(async ({ ctx, input }) => {
    const result = await acceptTeamInvitation(ctx.user, input.token);
    ctx.res.cookie(WORKSPACE_COOKIE, `${ctx.user.id}:${result.ownerId}`, { ...getSessionCookieOptions(ctx.req), sameSite: "lax", maxAge: 30 * 24 * 60 * 60 * 1000 });
    return { ...result, actorId: ctx.user.id };
  }),
});
