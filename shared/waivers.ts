import { z } from "zod";
export const WAIVER_CONSENT="I have read the displayed waiver, agree to its terms, and intend my typed name to be my electronic signature. If signing for another participant, I confirm that I am their parent or legal guardian and have authority to sign for them.";
export const waiverFormInput=z.object({
 title:z.string().trim().min(1).max(255),
 organization:z.string().trim().min(1).max(255),
 body:z.string().trim().min(10).max(60000),
 validityDays:z.number().int().min(1).max(3650),
 retentionDays:z.number().int().min(365).max(3650),
 signerPolicy:z.enum(["either","self","guardian"]).optional(),
});
export const publicWaiverSigningInput=z.object({
 token:z.string().regex(/^[a-f0-9]{48}$/),
 revision:z.number().int().positive(),
 submissionId:z.string().uuid(),
 participant:z.string().trim().min(1).max(255),
 signer:z.string().trim().min(1).max(255),
 email:z.string().trim().email().max(320),
 signerType:z.enum(["self","guardian"]),
 signature:z.string().trim().min(1).max(255),
 signatureDrawing:z.array(z.array(z.tuple([z.number().min(0).max(1),z.number().min(0).max(1)])).min(2).max(250)).max(30).optional(),
 consent:z.literal(true),
}).refine(v=>v.signature.toLocaleLowerCase()===v.signer.toLocaleLowerCase(),"Type the signer name exactly as shown.").refine(v=>v.signerType==="guardian"||v.participant.toLocaleLowerCase()===v.signer.toLocaleLowerCase(),"A self-signing participant must sign in their own name.");
export function waiverDates(signedAt:Date,validityDays:number,retentionDays:number){
 const at=(days:number)=>new Date(signedAt.getTime()+days*86400000);
 return {expiresAt:at(validityDays),retainUntil:at(Math.max(365,retentionDays,validityDays))};
}
export function waiverStatus(record:{expiresAt:Date;voidedAt:Date|null},now=new Date()){
 if(record.voidedAt)return "voided" as const;
 return record.expiresAt<=now?"expired" as const:"valid" as const;
}
