import {describe,it,expect} from "vitest";
import {draftSignersSchema,draftSignerOrderSchema,resolveDraftSigners,resolveFieldSigner,signerColor,draftAssignmentError,missingSignerFields} from "../shared/draftSigners";
import {readFileSync} from "node:fs";
describe("draft signer placement",()=>{
 it("preserves the number of configured signers and roles, including unassigned slots",()=>{
  const signers=[{role:"Provider"},{role:"Client"},{role:"Witness"},{role:"Partner"}];
  expect(resolveDraftSigners(signers,[{draftSignerOrder:2}],[])).toEqual(signers);
  expect(new Set(signers.map((_,i)=>signerColor(i+1))).size).toBe(4);
 });
 it("keeps existing recipient routing, defaults older fields to signer one",()=>{
  const recipients=[{id:10,signingOrder:1},{id:11,signingOrder:2}];
  expect(resolveFieldSigner({recipientId:11},recipients)).toBe(2);
  expect(resolveFieldSigner({draftSignerOrder:1,recipientId:11},recipients)).toBe(2);
  expect(resolveFieldSigner({draftSignerOrder:4},recipients)).toBe(4);
  expect(resolveFieldSigner({},[])).toBe(1);
  expect(resolveDraftSigners(undefined,[{draftSignerOrder:4}],recipients)).toHaveLength(4);
 });
 it("validates slot assignments and no missing signers before sending",()=>{
  const signs=[{role:"Client"},{role:"Provider"}];
  expect(draftAssignmentError(signs,[1,2,2])).toBeNull();
  expect(draftAssignmentError(signs,[3])).not.toBeNull();
  expect(missingSignerFields(4,[1,1,3])).toEqual([2,4]);
  expect(draftSignersSchema.safeParse(Array(11).fill({role:""})).success).toBe(false);
  expect(draftSignerOrderSchema.safeParse(0).success).toBe(false);
 });
 it("wires the layout to persisted field orders and initializes the send screen",()=>{
  const prepare=readFileSync(new URL("../client/src/pages/InteractivePreparePage.tsx",import.meta.url),"utf8");
  const send=readFileSync(new URL("../client/src/pages/WorkflowPages.tsx",import.meta.url),"utf8");
  expect(prepare).toContain("draftSignerOrder:field.signerOrder??1");
  expect(prepare).toContain('application/x-flowdocs-signer');
  expect(send).toContain('resolveFieldSigner(f,detail.recipients)');
  expect(send).toContain('Enter a name and email for every signer.');
 });
});
