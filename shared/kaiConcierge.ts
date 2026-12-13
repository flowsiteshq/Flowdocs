import { z } from "zod";
import { stateCodeSchema } from "./jurisdictionReview";

export const conciergeModeSchema = z.enum(["draft", "review", "help"]);
export const conciergeMessageSchema = z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(16000) });
export const conciergeSignerSchema = z.object({ name: z.string().trim().max(120), email: z.string().trim().max(320), role: z.string().trim().max(60).optional() });
export const conciergeStateSchema = z.object({
  messages: z.array(conciergeMessageSchema).max(200).default([]),
  input: z.string().max(12000).default(""),
  title: z.string().trim().max(255).default(""),
  body: z.string().max(60000).default(""),
  signers: z.array(conciergeSignerSchema).max(10).default([]),
  signingRequested: z.boolean().default(false),
  jurisdictionState: stateCodeSchema.optional(),
}).refine(value => value.messages.reduce((sum, message) => sum + message.content.length, 0) <= 240000, "This conversation is full. Your saved notes remain available; start a separate document for a new topic.");
export type ConciergeState = z.infer<typeof conciergeStateSchema>;
export type ConciergeMessage = z.infer<typeof conciergeMessageSchema>;
export type ConciergeSigner = z.infer<typeof conciergeSignerSchema>;
export type ConciergeMode = z.infer<typeof conciergeModeSchema>;
export type ConciergeSession = ConciergeState & {
  id: string;
  workflowId: string;
  version: number;
  mode: ConciergeMode;
  documentId: number | null;
  status: "collecting" | "draft" | "prepared" | "working" | "error";
  completed: boolean;
  creditUsed: boolean;
  updatedAt: string;
  lastError: string | null;
};
export const conciergeOpenSchema = z.object({
  id: z.string().uuid().optional(), workflowId: z.string().uuid().optional(), documentId: z.number().int().positive().optional(),
  new: z.boolean().optional(), mode: conciergeModeSchema.optional(),
  legacy: z.object({ mode: conciergeModeSchema.optional(), messages: z.array(conciergeMessageSchema).max(200).optional(), input: z.string().max(12000).optional(), title: z.string().trim().max(255).optional(), body: z.string().max(60000).optional(), signers: z.array(conciergeSignerSchema).max(10).optional(), signingRequested: z.boolean().optional(), jurisdictionState: stateCodeSchema.optional() }).optional(),
}).refine(value => !value.new || (!value.id && !value.workflowId && !value.documentId), "A new conversation cannot reuse another session or document.");
export const conciergeSaveSchema = z.object({
  id: z.string().uuid(), expectedVersion: z.number().int().nonnegative(),
  messages: z.array(conciergeMessageSchema).max(200).optional(), input: z.string().max(12000).optional(), title: z.string().trim().max(255).optional(), body: z.string().max(60000).optional(),
  signers: z.array(conciergeSignerSchema).max(10).optional(), signingRequested: z.boolean().optional(), jurisdictionState: stateCodeSchema.nullish(),
});
export const conciergeTurnSchema = z.object({
  id: z.string().uuid(), expectedVersion: z.number().int().nonnegative(), turnId: z.string().uuid(), prompt: z.string().trim().min(1).max(12000),
  action: z.enum(["discuss", "generate", "revise"]).default("generate"), voice: z.boolean().optional(), signingRequested: z.boolean().optional(), jurisdictionState: stateCodeSchema.optional(), localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export const conciergePrepareSchema = z.object({
  id: z.string().uuid(), expectedVersion: z.number().int().nonnegative(), title: z.string().trim().max(255).optional(), body: z.string().max(60000).optional(), signers: z.array(conciergeSignerSchema).max(10).optional(), prepare: z.boolean().default(false),
});
export type ConciergeTurnResult = { session: ConciergeSession; reply: string; charged: boolean; kind: string; navigate?: string };
export type ConciergePrepareResult = { session: ConciergeSession; navigate: string; missing?: string[] };
