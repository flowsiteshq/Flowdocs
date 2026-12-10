import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildStudioPdf } from "./studioPdf";
import { STUDIO_TEMPLATES } from "../shared/studioTemplates";
import { trialRemaining, trialSendError } from "../shared/trial";
describe("Document Studio",()=>{
  it("creates a valid multipage PDF with correct page count", async()=>{
    const result=await buildStudioPdf("Sample contract",Array.from({length:100},(_,i)=>"## Section "+i+"\nA fictional entry for document testing.").join("\n"));
    expect(result.pageCount).toBeGreaterThan(1);
    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(result.pageCount);
  });
  it("exports each starter outline",async()=>{
    for(const t of STUDIO_TEMPLATES.filter(t=>t.body))expect((await buildStudioPdf(t.title,t.body)).pageCount).toBeGreaterThan(0);
  });
  it("wraps long unbroken words",async()=>expect((await buildStudioPdf("Test","A".repeat(2000))).pageCount).toBeGreaterThan(0));
  it("refuses unsupported characters rather than silently modifying document text",async()=>expect(buildStudioPdf("Test","😀")).rejects.toThrow("does not support"));
});
describe("One-time introductory sends",()=>{
  it("does not replenish the three requests",()=>{expect(trialRemaining(2)).toBe(1);expect(trialRemaining(3)).toBe(0);expect(trialSendError(3,1)).toContain("used");});
  it("allows up to two recipients",()=>{expect(trialSendError(0,2)).toBeNull();expect(trialSendError(0,3)).toContain("two recipients")});
});
import {canSignInSequence,deliverableRecipients} from "../shared/flowdocs";
describe("Signing order",()=>{
  it("does not deliver a sequential link before earlier signers finish",()=>{
    const people=[{signingOrder:1,status:"pending"},{signingOrder:2,status:"pending"}];
    expect(deliverableRecipients(people,"sequential")).toEqual([people[0]]);
    expect(canSignInSequence(people[1],people,"sequential")).toBe(false);
    expect(deliverableRecipients(people,"parallel")).toEqual(people);
    people[0].status="signed";
    expect(canSignInSequence(people[1],people,"sequential")).toBe(true);
    expect(deliverableRecipients(people,"sequential")).toEqual([people[1]]);
  })
});
import { nextReminderAt,REMINDER_LIMIT } from "../shared/reminders";
it("schedules reminders three days apart with a finite cap",()=>{
  expect(nextReminderAt(new Date("2026-12-10T00:00:00Z")).toISOString()).toBe("2026-12-13T00:00:00.000Z");
  expect(REMINDER_LIMIT).toBe(3);
});
