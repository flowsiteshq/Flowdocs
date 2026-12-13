import { parse } from "cookie";
import { and, eq, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import type { Request } from "express";
import { teamMembers, users, type User } from "../drizzle/schema";
import { getDb } from "./db";

export const WORKSPACE_COOKIE = "flowdocs_workspace";
export type WorkspaceRole = "owner" | "admin" | "member";
export type WorkspaceAccess = { ownerId: number; role: WorkspaceRole; actor: User; owner: User };

export function requestedWorkspaceOwner(req: Pick<Request, "headers">, actorId: number) {
  const value = parse(req?.headers?.cookie ?? "")[WORKSPACE_COOKIE];
  const match = value?.match(/^(\d+):(\d+)$/);
  if (!match || Number(match[1]) !== actorId) return actorId;
  const ownerId = Number(match[2]);
  return Number.isSafeInteger(ownerId) && ownerId > 0 ? ownerId : actorId;
}

export function requireWorkspaceRole(access: Pick<WorkspaceAccess, "role">, minimum: "owner" | "admin") {
  if (access.role !== "owner" && (minimum === "owner" || access.role !== "admin")) {
    throw new TRPCError({ code: "FORBIDDEN", message: minimum === "owner" ? "Only the workspace owner can manage this setting." : "A workspace administrator is required for this action." });
  }
}

export async function resolveWorkspaceAccess(actor: User, ownerId: number): Promise<WorkspaceAccess> {
  if (actor.id === ownerId) return { ownerId, role: "owner", actor, owner: actor };
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Workspace access is temporarily unavailable." });
  const [membership] = await db.select().from(teamMembers).where(and(eq(teamMembers.ownerId, ownerId), eq(teamMembers.userId, actor.id), eq(teamMembers.inviteStatus, "active"), isNull(teamMembers.revokedAt))).limit(1);
  if (!membership || !membership.acceptedAt || !["admin", "member"].includes(membership.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "You no longer have access to this workspace. Choose your own workspace from the workspace menu." });
  }
  const [owner] = await db.select().from(users).where(eq(users.id, ownerId)).limit(1);
  if (!owner) throw new TRPCError({ code: "FORBIDDEN", message: "This workspace is unavailable." });
  return { ownerId, role: membership.role as "admin" | "member", actor, owner };
}

export async function workspaceAccessForRequest(actor: User, req: Pick<Request, "headers">) {
  const ownerId = requestedWorkspaceOwner(req, actor.id);
  // A tab that was opened before another tab switched the shared cookie must
  // never save its old draft into the newly selected workspace.
  const expected = req?.headers?.["x-flowdocs-workspace"];
  if (typeof expected === "string" && expected !== `${actor.id}:${ownerId}`) {
    throw new TRPCError({ code: "CONFLICT", message: "The active workspace changed in another tab. Reload this page before continuing." });
  }
  return resolveWorkspaceAccess(actor, ownerId);
}
