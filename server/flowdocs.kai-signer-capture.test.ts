import {describe,it,expect} from "vitest";
import {blankKaiSigner,captureKaiSigner} from "../shared/kaiSigning";
import {voiceAction,voiceSigningIntent} from "../shared/kaiVoice";

describe("Kai recipient capture separates commands from exact identities",()=>{
 it("never stores preparation or navigation commands as a recipient name",()=>{
  for(const command of ["Prepare this document for signatures.","Prepare for signatures","Get it ready","Open review","Please make it ready for signing","Continue","Signatures","This document","Send the agreement out for signing"]){
   expect(captureKaiSigner([blankKaiSigner()],command),command).toBeNull();
  }
 });
 it("recognizes the concierge button's exact command as preparation",()=>{
  for(const text of ["Prepare this document for signatures.","Make my document ready for signing","Send this agreement out for signing","Email our document"]){
   expect(voiceSigningIntent(text),text).toBe(true);
   expect(voiceAction(text,"draft",true,false),text).toBe("prepare");
  }
  expect(voiceSigningIntent("The document describes delivery timelines")).toBe(false);
 });
 it("retains explicitly supplied names and literal addresses in one turn",()=>{
  expect(captureKaiSigner([blankKaiSigner()],"Alex Example, alex@example.invalid")).toEqual([{name:"Alex Example",email:"alex@example.invalid"}]);
  expect(captureKaiSigner([blankKaiSigner()],"Send this document to Alex Example, alex@example.invalid")).toEqual([{name:"Alex Example",email:"alex@example.invalid"}]);
  expect(captureKaiSigner([blankKaiSigner()],"The signer is Marie O’Neill")).toEqual([{name:"Marie O’Neill",email:""}]);
 });
 it("preserves name-only and deliberately dictated email followups",()=>{
  const rows=captureKaiSigner([blankKaiSigner()],"李 明")!;
  expect(rows).toEqual([{name:"李 明",email:""}]);
  expect(captureKaiSigner(rows,"li dot ming at example dot test")).toEqual([{name:"李 明",email:"li.ming@example.test"}]);
 });
 it("accepts an explicit corrected name with an address only for the unfinished row",()=>{
  expect(captureKaiSigner([{name:"Alex Oldname",email:""}],"Alex Example, alex@example.invalid")).toEqual([{name:"Alex Example",email:"alex@example.invalid"}]);
  const complete=[{name:"Original Signer",email:"original@example.invalid"}];
  expect(captureKaiSigner(complete,"Alex Example, alex@example.invalid")).toBeNull();
 });
});
