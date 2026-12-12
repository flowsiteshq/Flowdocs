import {describe,it,expect} from "vitest";
import {AGREEMENT_PROFILES,agreementKnowledgeContext,selectAgreementProfiles} from "../shared/kaiAgreementKnowledge";
import {STUDIO_TEMPLATES} from "../shared/studioTemplates";
describe("Kai agreement knowledge",()=>{
 it("covers every built-in guided template and routes all profile primary aliases",()=>{
  const ids=AGREEMENT_PROFILES.map(p=>p.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.length).toBeGreaterThanOrEqual(70);
  expect(AGREEMENT_PROFILES.flatMap(p=>p.templateId?[p.templateId]:[]).sort()).toEqual(STUDIO_TEMPLATES.filter(t=>t.id!=="blank").map(t=>t.id).sort());
  for(const profile of AGREEMENT_PROFILES)expect(selectAgreementProfiles(["Please create a "+profile.aliases[0]]).map(p=>p.id)).toContain(profile.id);
 });
 it("handles spoken intent, prior context, and industry-specific details",()=>{
  expect(selectAgreementProfiles(["I want an NDA for a staffing company","Make the agreement ready for signature"])[0].id).toBe("nda");
  expect(selectAgreementProfiles(["Create an agreement for a martial arts student"])[0].id).toBe("membership");
  expect(selectAgreementProfiles(["Make a commercial lease for the office"])[0].id).toBe("commercial");
  expect(selectAgreementProfiles(["Create a SaaS agreement"])[0].id).toBe("saas");
  expect(selectAgreementProfiles(["Make a personal guarantee"])[0].id).toBe("guarantee");
  const context=agreementKnowledgeContext(["Create a commercial lease for Example Properties"]);
  expect(context).toContain("base rent");
  expect(context).toContain("jurisdiction-specific specialist review");
  expect(context).not.toContain("Example Properties");
 });
 it("supports unknown and hybrid requests without inventing forms or statutes",()=>{
  expect(agreementKnowledgeContext(["Create an unusual intercompany arrangement"])).toContain("No exact match");
  expect(agreementKnowledgeContext(["Create a marketing agreement with an IP assignment"])).toContain("IP assignment agreement");
  expect(agreementKnowledgeContext([])).toContain("for unlisted or hybrid transactions create a custom draft");
  expect(agreementKnowledgeContext([])).toContain("never claim enforceability or compliance");
 });
});
