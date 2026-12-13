import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { workspacePreferences } from "../drizzle/schema";
import { defaultWorkspacePreferences, sendingPausedMessage, workspaceProfileInput, workspaceSecurityInput } from "../shared/workspacePreferences";
import { getDb } from "./db";
import { workspaceProcedure as protectedProcedure, workspaceAdminProcedure, router } from "./_core/trpc";

export async function getWorkspacePreferences(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Workspace unavailable");
  const [row] = await db.select().from(workspacePreferences).where(eq(workspacePreferences.userId,userId)).limit(1);
  return row ? { workspaceName: row.workspaceName, organizationName: row.organizationName, sendingPaused: row.sendingPaused } : {...defaultWorkspacePreferences};
}
export async function assertWorkspaceSendingAllowed(userId:number) {
  if ((await getWorkspacePreferences(userId)).sendingPaused) throw new TRPCError({code:"FORBIDDEN",message:sendingPausedMessage});
}
export const workspaceRouter = router({
  preferences: protectedProcedure.query(({ctx})=>getWorkspacePreferences(ctx.user.id)),
  updateProfile: workspaceAdminProcedure.input(workspaceProfileInput).mutation(async ({ctx,input})=>{
    const db = await getDb();
    if (!db) throw new Error("Workspace unavailable");
    await db.insert(workspacePreferences).values({userId:ctx.user.id,...input}).onDuplicateKeyUpdate({set:input});
    return getWorkspacePreferences(ctx.user.id);
  }),
  updateSecurity: workspaceAdminProcedure.input(workspaceSecurityInput).mutation(async ({ctx,input})=>{
    const db = await getDb();
    if (!db) throw new Error("Workspace unavailable");
    await db.insert(workspacePreferences).values({userId:ctx.user.id,...input}).onDuplicateKeyUpdate({set:input});
    return getWorkspacePreferences(ctx.user.id);
  }),
});
