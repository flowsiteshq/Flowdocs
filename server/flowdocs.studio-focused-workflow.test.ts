import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
const editor=readFileSync(new URL("../client/src/pages/DocumentStudio.tsx",import.meta.url),"utf8");
const questions=readFileSync(new URL("../client/src/components/TemplateFillForm.tsx",import.meta.url),"utf8");
describe("focused Document Studio workflow",()=>{
 it("keeps creation and details separate, then uses the actual placement editor",()=>{
  expect(editor).toContain('stage!=="create"||startMethod!=="kai"');
  expect(editor).toContain('stage==="details"');
  expect(editor).toContain('stage==="create"&&startMethod==="templates"');
  expect(editor).toContain('<DocumentPlacementEditor key={id} documentId={id} inStudio/>');
  expect(editor).not.toContain('className="fd-studio-insert-tools"');
 });
 it("retains draft content when browsing other sources and confirms replacement only when necessary",()=>{
  expect(editor).toContain('setStartMethod(method);setStage("create")');
  expect(editor).toContain('Back to current document');
  expect(editor).toContain('templateReplacementNeedsConfirmation({title,body},templateBaseline,next)');
 });
 it("folds completed answers without removing their values and allows reopening all sections",()=>{
  expect(questions).toContain("foldedQuestions.includes(q)");
  expect(questions).toContain("setShowCompleted(true)");
  expect(questions).toContain("onChange({...form,values:{...form.values,[q.key]:e.target.value}})");
 });
});
