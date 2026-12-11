export const COMPLETION_LINK_HOURS = 72;
export const COMPLETION_LINK_MS = COMPLETION_LINK_HOURS * 60 * 60 * 1000;
export function completionDownloadAvailable(completedAt: Date | string | null | undefined, now = Date.now()) {
  if (!completedAt) return false;
  const start = new Date(completedAt).getTime();
  return Number.isFinite(start) && now >= start && now < start + COMPLETION_LINK_MS;
}
export function exactRecipientEmail(email: string) {
  return email.trim().toLowerCase();
}
export function verifiedAccountEmail(user: {email: string | null; loginMethod: string | null; openId: string} | null | undefined) {
  // Only the Google OAuth callback sets this method after verifying email_verified.
  return user?.loginMethod === "google" && user.openId.startsWith("google:") && user.email ? exactRecipientEmail(user.email) : null;
}
export function completionAudience(recipients: {name:string;email:string;id:number;status:string}[], owner?: {name:string|null;email:string|null}) {
  const unique = new Map<string, {email:string;name:string;recipientId:number|null}>();
  for (const recipient of recipients) {
    const email=exactRecipientEmail(recipient.email);
    if(recipient.status==="signed" && email && !unique.has(email)) unique.set(email,{email,name:recipient.name,recipientId:recipient.id});
  }
  if(owner?.email){
    const email=exactRecipientEmail(owner.email);
    if(email&&!unique.has(email))unique.set(email,{email,name:owner.name||"FlowDocs customer",recipientId:null});
  }
  return Array.from(unique.values());
}
