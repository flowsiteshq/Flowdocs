import { z } from "zod";
export const payItemsSchema=z.array(z.object({
  description:z.string().trim().min(1).max(150),
  quantity:z.number().int().min(1).max(10000),
  unitAmount:z.number().int().min(1).max(100000000),
})).min(1).max(30).refine(items=>items.reduce((sum,item)=>sum+item.quantity*item.unitAmount,0)<=100000000,"Total must be at most $1,000,000.");
export type PayItem=z.infer<typeof payItemsSchema>[number];
export function paymentTotal(items:PayItem[]){return items.reduce((sum,item)=>sum+item.quantity*item.unitAmount,0)}
export function money(cents:number){return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(cents/100)}
export function parseMoney(value:string):number|null{const matched=value.trim().match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);if(!matched)return null;const cents=Number(matched[1])*100+Number((matched[2]??"").padEnd(2,"0"));return Number.isSafeInteger(cents)&&cents>0&&cents<=100000000?cents:null}
export function normalizePayerEmail(email:string){return email.trim().toLowerCase()}
export function proposalBody(items:PayItem[],notes:string,payerName:string){
  return `## Prepared for\n${payerName}\n\n## Pricing\n${items.map(i=>`${i.description} — ${i.quantity} × ${money(i.unitAmount)} = ${money(i.quantity*i.unitAmount)}`).join("\n")}\n\nTotal: ${money(paymentTotal(items))} USD\n\n## Scope and payment terms\n${notes.trim()||"[Describe the scope, due date and agreed payment terms before sending.]"}\n\n## Acceptance\n[Review the proposal and confirm the agreed terms before signing.]`
}
