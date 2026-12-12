import {afterEach,describe,it,expect,vi} from "vitest";
import {agreementResearchRequest,agreementResearchName,explicitReviewStates,skipJurisdictionAnswer,US_STATES,REVIEW_CATEGORIES,jurisdictionProfile,jurisdictionDraftContext,jurisdictionResearchSchema,addJurisdictionTerms,readJurisdictionTerms} from "../shared/jurisdictionReview";
import {createTemplateFill,renderTemplateFill,templateFillSchema} from "../shared/studioTemplateFill";
import {stateResearchDomains,parseJurisdictionResearch,researchJurisdiction} from "./jurisdictionResearch";
import {AGREEMENT_PROFILES} from "../shared/kaiAgreementKnowledge";
import {kaiInput} from "./kai";
const researched={status:"completed",output:[
 {type:"web_search_call",status:"completed"},
 {type:"message",content:[{type:"output_text",text:"Texas has a statutory health spa framework; applicability and mandatory notices need review.",annotations:[{type:"url_citation",url:"https://tcss.legis.texas.gov/resources/OC/htm/OC.702.htm",title:"Texas Occupations Code"}]}]}
]};
describe("jurisdiction-aware drafting",()=>{
 afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()});
 it("covers all 50 states plus DC and every review category without suggesting unresearched compliance",()=>{
  expect(new Set(US_STATES.map(([code])=>code)).size).toBe(51);
  for(const [state,name] of US_STATES)for(const [category] of REVIEW_CATEGORIES){
   const profile=jurisdictionProfile(state,category);expect(profile.name).toBe(name);expect(profile.questions.length).toBeGreaterThan(0);expect(profile.sources.every(x=>x.url.startsWith("https://"))).toBe(true);
  }
  expect(jurisdictionProfile("MD","membership").summary).toContain("self-defense schools");
  expect(jurisdictionProfile("TX","membership").summary).toContain("Chapter 702");
  expect(jurisdictionProfile("CA","nda").summary).toContain("employment");
  expect(jurisdictionProfile("AK","lease").hasStateReference).toBe(false);
  expect(jurisdictionProfile("AK","lease").summary).toContain("not yet been mapped");
  expect(jurisdictionDraftContext("TX")).toContain("not an agreed choice of law");
  expect(jurisdictionResearchSchema.safeParse({state:"INVALID",category:"membership"}).success).toBe(false);
 });
 it("maps all 72 agreement profiles across every supported state without guessing a location",()=>{
  for(const [state] of US_STATES){
   expect(stateResearchDomains(state).length).toBeGreaterThan(10);
   for(const p of AGREEMENT_PROFILES){
    const r=agreementResearchRequest(state,[p.aliases[0]]);
    expect(r.agreementProfileId).toBe(p.id);
    expect(agreementResearchName(r)).toBe(p.title);
    expect(jurisdictionResearchSchema.safeParse(r).success).toBe(true);
   }
  }
  expect(explicitReviewStates("The student is in Maryland and the business is in Texas")).toEqual(["MD","TX"]);
  expect(explicitReviewStates("Texas",true)).toEqual(["TX"]);
  expect(explicitReviewStates("TX",true)).toEqual(["TX"]);
  expect(explicitReviewStates("I need a contract in my company",true)).toEqual([]);
  expect(explicitReviewStates("The business is My Texas Company")).toEqual([]);
  expect(explicitReviewStates("Washington, DC",true)).toEqual(["DC"]);
  expect(skipJurisdictionAnswer("Not sure.")).toBe(true);
  expect(jurisdictionResearchSchema.safeParse({state:"TX",category:"lease",agreementProfileId:"CUSTOMER PRIVATE TEXT"}).success).toBe(false);
 });
 it("persists only explicitly approved terms; changing review state never overwrites existing text",()=>{
  const form=createTemplateFill("membership")!,original=renderTemplateFill(form);
  expect(renderTemplateFill({...form,jurisdictionState:"TX"})).toBe(original);
  const terms={state:"TX" as const,text:"Reviewed fictional rights-preserving language."};
  const localized={...form,jurisdictionState:"TX" as const,jurisdictionTerms:terms};
  const body=renderTemplateFill(localized);
  expect(body).toContain(terms.text);
  expect(body.indexOf(terms.text)).toBeLessThan(body.indexOf("## 12. Review and acceptance"));
  expect(renderTemplateFill({...localized,jurisdictionState:"CA"})).toBe(body);
  expect(templateFillSchema.safeParse(localized).success).toBe(true);
  expect(readJurisdictionTerms(body)).toEqual(terms);
  const updated=addJurisdictionTerms(body,{state:"CA",text:"Different reviewed wording."});
  expect(updated).not.toContain(terms.text);
  expect(updated.match(/Additional state-specific terms/g)).toHaveLength(1);
 });
 it("ignores model-created URLs and requires a completed search plus real government citations",()=>{
  expect(parseJurisdictionResearch(researched,{state:"TX",category:"membership"}).sources).toEqual([{title:"Texas Occupations Code",url:"https://tcss.legis.texas.gov/resources/OC/htm/OC.702.htm"}]);
  expect(()=>parseJurisdictionResearch(researched,{state:"CA",category:"membership"})).toThrow(/non-government/);
  expect(()=>parseJurisdictionResearch({...researched,output:[researched.output[1]]},{state:"TX",category:"membership"})).toThrow("not completed");
  expect(()=>parseJurisdictionResearch({...researched,output:[researched.output[0],{type:"message",content:[{type:"output_text",text:"Unverified conclusion with a made up link.",annotations:[{type:"url_citation",url:"https://gov.example.com/fake"}]}]}]},{state:"TX",category:"membership"})).toThrow(/official-source|non-government/);
 });
 it("search sends only jurisdiction and category, never customer data or document contents",async()=>{
  vi.stubEnv("OPENAI_API_KEY","synthetic");vi.stubEnv("KAI_MODEL","synthetic");
  const fn=vi.fn().mockResolvedValue({ok:true,json:async()=>researched});vi.stubGlobal("fetch",fn);
  await researchJurisdiction({state:"TX",category:"membership"});
  const request=JSON.parse(fn.mock.calls[0][1].body);
  expect(fn.mock.calls[0][0]).toBe("https://api.openai.com/v1/responses");
  expect(request.input).toContain("Texas");
  expect(request.input).toContain("Membership / fitness / training");
  expect(request.tools[0]).toMatchObject({type:"web_search",search_context_size:"medium",filters:{allowed_domains:expect.arrayContaining(["texas.gov","state.tx.us","govinfo.gov"])}});
  expect(request.store).toBe(false);
  expect(kaiInput.safeParse({mode:"help",action:"discuss",stateResearch:{state:"TX",category:"membership"},messages:[{role:"user",content:"Generic research"}]}).success).toBe(true);
  expect(kaiInput.safeParse({mode:"draft",action:"generate",stateResearch:{state:"TX",category:"membership"},messages:[{role:"user",content:"Generic research"}]}).success).toBe(false);
 });
});
