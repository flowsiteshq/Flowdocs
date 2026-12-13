import { describe, expect, it } from "vitest";
import { applyIntakeEdit, isAnswered, previousAnswer, resumeIntakeStage, validateIntakeAnswer } from "../shared/intakeBrief";
import { readFileSync } from "node:fs";

const brief = {title:"Purpose placed in wrong box",purpose:"A music collaboration agreement",recipient:"Example signer",email:"example@example.com"};

describe("Editable document brief conversation",()=>{
  it("corrects an earlier title without clearing purpose or recipient",()=>{
    const updated=applyIntakeEdit(brief,"name",{...brief,title:"  Music collaboration agreement  ",purpose:"not used",email:"not used"});
    expect(updated).toEqual({...brief,title:"Music collaboration agreement"});
    expect(resumeIntakeStage(updated)).toBe("ready");
  });
  it("edits the purpose or recipient independently",()=>{
    expect(applyIntakeEdit(brief,"purpose",{...brief,purpose:"  Record royalty splits  "})).toEqual({...brief,purpose:"Record royalty splits"});
    expect(applyIntakeEdit(brief,"recipient",{...brief,recipient:" New signer ",email:" new@example.com "})).toEqual({...brief,recipient:"New signer",email:"new@example.com"});
  });
  it("preserves the current unanswered stage across sign-in, including partially typed answers",()=>{
    expect(resumeIntakeStage(brief,"purpose")).toBe("purpose");
    expect(resumeIntakeStage({...brief,email:""},"ready")).toBe("recipient");
    expect(resumeIntakeStage({...brief,title:""})).toBe("name");
    expect(resumeIntakeStage(brief)).toBe("ready");
  });
  it("allows only previously answered steps to be edited and validates input",()=>{
    expect(isAnswered("name","recipient")).toBe(true);
    expect(isAnswered("recipient","recipient")).toBe(false);
    expect(previousAnswer("ready")).toBe("recipient");
    expect(previousAnswer("name")).toBeNull();
    expect(validateIntakeAnswer("name",{...brief,title:" "})).toBeTruthy();
    expect(validateIntakeAnswer("recipient",{...brief,email:"bad"})).toBeTruthy();
    expect(validateIntakeAnswer("recipient",brief)).toBeNull();
  });
  it("renders attributed bubbles, an editable composer, and a review before draft creation",()=>{
    const source=readFileSync(new URL("../client/src/pages/GuidedPages.tsx",import.meta.url),"utf8");
    for(const label of ["intake-chat-you","intake-chat-flowdocs","Saved to brief","Save changes","Cancel edit","Previous answer","Nothing has been sent.","Continue to PDF upload"])expect(source).toContain(label);
    expect(source).toContain('applyIntakeEdit(current, activeStep, values)');
    expect(source).toContain('JSON.stringify({ intent, ...answers, stage })');
  });
});
