export type VoiceMode="draft"|"review"|"help";
export type VoiceAction="discuss"|"generate"|"revise"|"prepare"|"new-task";
export const KAI_VOICE_MAX_SECONDS=35;
export const KAI_VOICE_MAX_BYTES=2_000_000;
/** Speech selects drafting intent, never document delivery or signature placement. */
export function voiceAction(text:string,mode:VoiceMode,completed:boolean,pendingDraft:boolean):VoiceAction {
 const normalized=text.trim().toLowerCase().replace(/[.!?]+$/,"");
 if(completed&&mode==="draft"&&(/^(yes|sure|okay|ok|please do|go ahead)([ ,.!]+please)?$/.test(normalized)||/\b(send|email|deliver|prepare for sign|request sign|sign it)\b/.test(normalized)))return "prepare";
 if(completed&&/\b(create|draft|write|generate|make)\b/.test(normalized))return "new-task";
 if(completed&&/\b(revise|change|modify|update|edit|replace|add|remove|correct)\b/.test(normalized))return "revise";
 if(mode==="help")return "discuss";
 if(!completed&&(pendingDraft||/\b(create|draft|write|generate|prepare|make|give me)\b/.test(normalized)||(mode==="review"&&/\b(review|analyze|summarize)\b/.test(normalized))))return "generate";
 return "discuss";
}
export function voiceAnnouncement(reply:string,completed:boolean,mode:VoiceMode,action:VoiceAction){
 if(action==="prepare")return "Your draft is ready for the next step. When you're safely parked, open Document Studio, review the agreement, and verify the recipient email addresses and signature fields. Nothing has been sent.";
 if(action==="new-task")return "Start a new task when you're ready to create another document. Your current draft remains saved.";
 if(completed&&(action==="generate"||action==="revise"))return mode==="review"?"Your contract review is ready. You can read it on screen when it's safe.":"Your agreement draft is ready. I've saved it in your Kai workspace. Would you like to prepare it for signatures? Review the agreement and recipient details before sending.";
 return reply.replace(/[\x60#*_]/g,"").replace(/\s+/g," ").slice(0,1500);
}
