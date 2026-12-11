import {describe,it,expect} from "vitest";
import {applyKaiTemplate,parseKaiStudio,parseKaiFill,kaiFillDirective} from "../shared/kaiStudio";
import {appendKaiNotes,answerComplete,missingTemplateAnswers,remainingTemplateMarkers,renderTemplateFill,mergeKaiFill,confirmTemplateAnswer,templateFillSchema} from "../shared/studioTemplateFill";
import {kaiInput} from "./kai";

const prompt="Example A LLC and Example B LLC are evaluating a potential partnership; confidential information will be exchanged.";
const base={kind:"template",templateId:"nda",title:"Example NDA",reason:"Matches NDA",signers:[{role:"Signer",fields:["signature"]}],questions:[]};
describe("Kai retains known facts and original prompt context",()=>{
 it("uses supplied names and purpose even if a separate detail remains unclear",()=>{
  const parsed=parseKaiStudio(JSON.stringify({...base,answers:{duration:"3 years"},partialAnswers:{parties:{text:prompt,question:"Is the disclosure mutual or one-way?"}}}));
  expect(parsed.kind).toBe("template");
  if(parsed.kind!=="template")throw Error("Expected template");
  const f=applyKaiTemplate(parsed,undefined,[prompt]);
  expect(f.values.parties).toBe(prompt);
  expect(f.kaiNotes).toEqual([prompt]);
  expect(f.pendingDetails?.parties).toBe("Is the disclosure mutual or one-way?");
  expect(answerComplete(f,"parties")).toBe(false);
  expect(renderTemplateFill(f)).toContain(prompt);
  expect(remainingTemplateMarkers(renderTemplateFill(f),"nda")).toContain("[Identify the parties and reason for disclosure.]");
  expect(templateFillSchema.safeParse(f).success).toBe(true);
 });
 it("salvages a legacy mixed extraction instead of discarding all known facts",()=>{
  const parsed=parseKaiStudio(JSON.stringify({...base,answers:{parties:"Example A LLC and Example B LLC are evaluating a partnership; the disclosure direction is not specified.",duration:"3 years"}}));
  expect(parsed.kind).toBe("template");
  if(parsed.kind!=="template")throw Error("Expected template");
  const f=applyKaiTemplate(parsed);
  expect(f.values.parties).toContain("Example A LLC and Example B LLC are evaluating a partnership");
  expect(f.values.parties).not.toContain("not specified");
  expect(missingTemplateAnswers(f).map(q=>q.key)).toContain("parties");
 });
 it("combines original notes and later answer, clears the pending marker once resolved, preserves duration",()=>{
  const plan=parseKaiStudio(JSON.stringify({...base,answers:{duration:"3 years"},partialAnswers:{parties:{text:prompt,question:"Which party is disclosing?"}}}));
  if(plan.kind!=="template")throw Error();
  let f=applyKaiTemplate(plan,undefined,[prompt]);
  const notes=appendKaiNotes(f.kaiNotes,["Both parties will disclose and receive."]);
  expect(notes).toEqual([prompt,"Both parties will disclose and receive."]);
  const result=parseKaiFill(JSON.stringify({answers:{parties:"Example A LLC and Example B LLC mutually disclose and receive confidential information to evaluate a potential partnership.",duration:"5 years"},questions:[]}),{templateId:"nda",keys:["parties"]});
  const next=mergeKaiFill({...f,kaiNotes:notes},result.answers,false,result.partialAnswers).form;
  expect(next.values.parties).toContain("mutually disclose and receive");
  expect(next.values.duration).toBe("3 years");
  expect(next.pendingDetails?.parties).toBeUndefined();
  expect(remainingTemplateMarkers(renderTemplateFill(next),"nda")).not.toContain("[Identify the parties and reason for disclosure.]");
 });
 it("supports explicit confirmation after editing a partial section, and never includes an uncertainty note",()=>{
  const plan=parseKaiStudio(JSON.stringify({...base,answers:{},partialAnswers:{parties:{text:"Example A and Example B",question:"What is the purpose?"}}}));
  if(plan.kind!=="template")throw Error();
  const f=applyKaiTemplate(plan);
  expect(confirmTemplateAnswer(f,"parties","Purpose unknown")).toBe(f);
  const next=confirmTemplateAnswer(f,"parties","Example A and Example B both exchange information to evaluate an acquisition.");
  expect(answerComplete(next,"parties")).toBe(true);
 });
 it("keeps prior user messages in a valid nonbillable targeted request",()=>{
  const messages=[{role:"user",content:prompt},{role:"user",content:"Both parties disclose."}];
  expect(kaiInput.safeParse({mode:"draft",action:"discuss",studioFill:{templateId:"nda",keys:["parties"]},messages}).success).toBe(true);
  expect(kaiFillDirective({templateId:"nda",keys:["parties"]})).toContain("do not ask again for names or purpose");
  expect(appendKaiNotes(["original","one","two","three"],["four"])).toEqual(["original","two","three","four"]);
 });
});
