import { z } from "zod";
export const MAX_DRAFT_SIGNERS=10;
export const draftSignersSchema=z.array(z.object({role:z.string().trim().max(60)})).min(1).max(MAX_DRAFT_SIGNERS);
export const draftSignerOrderSchema=z.number().int().min(1).max(MAX_DRAFT_SIGNERS);
export type DraftSigner=z.infer<typeof draftSignersSchema>[number];
const COLORS=["#2563eb","#15803d","#7e22ce","#c2410c","#be185d","#0e7490","#854d0e","#4338ca","#475569","#a21caf"];
export function signerColor(order:number){return COLORS[(Math.max(1,order)-1)%COLORS.length]}
export function signerLabel(order:number,signers:DraftSigner[]){return "Signer "+order+(signers[order-1]?.role?" · "+signers[order-1].role:"")}
type Recipient={id:number;signingOrder:number;name?:string};
type Field={draftSignerOrder?:number|null;recipientId?:number|null};
export function resolveFieldSigner(field:Field,recipients:Recipient[]){
  return recipients.find(r=>r.id===field.recipientId)?.signingOrder??field.draftSignerOrder??1;
}
export function resolveDraftSigners(saved:DraftSigner[]|null|undefined,fields:Field[],recipients:Recipient[]):DraftSigner[]{
  const count=Math.max(1,saved?.length??0,...fields.map(f=>resolveFieldSigner(f,recipients)),...recipients.map(r=>r.signingOrder));
  return Array.from({length:count},(_,i)=>({role:saved?.[i]?.role??""}));
}
export function draftAssignmentError(signers:DraftSigner[],orders:number[]){
  return orders.some(n=>!Number.isInteger(n)||n<1||n>signers.length)?"Every field must belong to a configured signer.":null;
}
export function missingSignerFields(count:number,orders:number[]){
  return Array.from({length:count},(_,i)=>i+1).filter(n=>!orders.includes(n));
}
