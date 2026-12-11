import {describe,it,expect} from "vitest";
import {signingQrMatrix} from "../client/src/lib/signingQr";
import {deliverableRecipients} from "../shared/flowdocs";
import {readFileSync} from "node:fs";
describe("private mobile signing QR",()=>{
 it("produces an actual square QR module matrix with three finder patterns",()=>{
   const testUrl="https://myflowdoc.com/sign/"+"a".repeat(32);
   const matrix=signingQrMatrix(testUrl);
   expect(matrix.length).toBe(33);
   expect(matrix.every(row=>row.length===matrix.length)).toBe(true);
   for(const [x,y] of [[0,0],[matrix.length-7,0],[0,matrix.length-7]]){
     for(let r=0;r<7;r++)for(let c=0;c<7;c++)expect(matrix[y+r][x+c]).toBe(r===0||r===6||c===0||c===6||(r>=2&&r<=4&&c>=2&&c<=4));
   }
   expect(signingQrMatrix(testUrl.replace(/a{32}/,"b".repeat(32)))).not.toEqual(matrix);
 });
 it("only exposes a QR for eligible, outstanding signers",()=>{
   const signers=[{id:1,signingOrder:1,status:"signed"},{id:2,signingOrder:2,status:"pending"},{id:3,signingOrder:3,status:"pending"}];
   expect(deliverableRecipients(signers,"sequential").map(r=>r.id)).toEqual([2]);
   expect(deliverableRecipients(signers,"parallel").map(r=>r.id)).toEqual([2,3]);
   const page=readFileSync(new URL("../client/src/pages/PersistedPages.tsx",import.meta.url),"utf8");
   const qr=readFileSync(new URL("../client/src/components/SigningQrDialog.tsx",import.meta.url),"utf8");
   expect(page).toContain('document.status==="pending"&&mobileSigners.has(recipient.id)');
   expect(qr).toContain('matrix.length+8');
   expect(qr).not.toContain("fetch(");
 });
});
