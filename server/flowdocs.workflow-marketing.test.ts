import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
const landing=readFileSync(new URL("../client/src/pages/LandingPage.tsx",import.meta.url),"utf8");
const subject=readFileSync(new URL("../client/src/pages/SubjectPages.tsx",import.meta.url),"utf8");
const page=readFileSync(new URL("../client/src/pages/WorkflowOverview.tsx",import.meta.url),"utf8");
describe("Public how-it-works page",()=>{
 it("routes desktop, mobile and hero links to the dedicated workflow page",()=>{
  expect((landing.match(/href="\/workflow">How it works/g)??[]).length).toBe(2);
  expect(landing).toContain('className="fd-cta fd-cta-outline" href="/workflow"');
  expect(landing).not.toContain('href="/#how-it-works"');
  expect(subject).toContain('export { default as WorkflowPage } from "./WorkflowOverview"');
 });
 it("demonstrates the actual workflow with consistent navigation and real product destinations",()=>{
  for(const text of ["<MarketingHeader/>","<MarketingFooter/>","<SampleSigningPreview/>","Start with a conversation.","Make the document yours.","Send it to the right people.","Keep every agreement in sight.","Nothing is sent until you confirm."])expect(page).toContain(text);
  for(const href of ["/kai?voice=1","/studio","/documents","/dashboard","/start","/platform"])expect(page).toContain('"'+href+'"');
 });
});
