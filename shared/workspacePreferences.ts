import { z } from "zod";

export const workspaceProfileInput = z.object({
  workspaceName: z.string().trim().min(1).max(80),
  organizationName: z.string().trim().max(120),
});
export const workspaceSecurityInput = z.object({ sendingPaused: z.boolean() });
export const defaultWorkspacePreferences = { workspaceName: "Default workspace", organizationName: "", sendingPaused: false };
export const sendingPausedMessage = "Signature requests are paused in workspace security settings. Resume sending to continue.";
