import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { requireWorkspaceRole, workspaceAccessForRequest } from "../teamAccess";
import { runWithWorkspaceActor } from "../workspaceActor";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

// Only workspace-scoped routers use this procedure. Identity, platform admin,
// received-by-email documents and invitation acceptance keep the real actor.
export const workspaceProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const workspace = await workspaceAccessForRequest(ctx.user, ctx.req);
  return runWithWorkspaceActor(ctx.user, workspace.ownerId, () => next({ ctx: { ...ctx, actor: ctx.user, user: workspace.owner, workspace } }));
});
export const workspaceAdminProcedure = workspaceProcedure.use(({ ctx, next }) => {
  requireWorkspaceRole(ctx.workspace, "admin");
  return next({ ctx });
});
export const workspaceOwnerProcedure = workspaceProcedure.use(({ ctx, next }) => {
  requireWorkspaceRole(ctx.workspace, "owner");
  return next({ ctx });
});

export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);
