import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
import {PLAN_LIST,KAI_LIMITS,KAI_FREE_LIMIT} from "../shared/plans";
import {TRIAL_SEND_LIMIT} from "../shared/trial";
import {marketingPages,publicMarketingPaths} from "../shared/marketingLibrary";
import {renderMarketingPage} from "./marketingLibrary";
const landing=readFileSync(new URL("../client/src/pages/LandingPage.tsx",import.meta.url),"utf8");
const platform=readFileSync(new URL("../client/src/pages/PlatformOverview.tsx",import.meta.url),"utf8");
describe("Dedicated public pricing page",()=>{
 it("routes homepage desktop and mobile navigation and marketing links to /pricing",()=>{
  expect((landing.match(/href="\/pricing">Pricing/g)??[]).length).toBe(2);
  expect(landing).not.toContain('href="/#pricing"');
  expect(platform).not.toContain('href="/#pricing"');
  expect(publicMarketingPaths).toContain("/pricing");
  expect(renderMarketingPage(marketingPages.find(p=>p.path==="/solutions/industries")!)).toContain('href="/pricing">Pricing');
  for(const p of marketingPages)expect(p.action[1]).not.toBe("/#pricing");
 });
 it("uses real checkout plan definitions, allowances, AI credits and plan destinations",()=>{
  const html=renderMarketingPage(marketingPages.find(p=>p.path==="/pricing")!);
  expect(html).toContain('id="flowdocs-pricing-layout"');
  expect(html).toContain('href="https://myflowdoc.com/pricing"');
  expect(html).toContain("Big ideas.");
  expect(html).toContain('aria-label="Plan comparison table"');
  expect(html).toContain("Frequently asked questions.");
  expect(html).toContain(TRIAL_SEND_LIMIT+" introductory signature requests");
  expect(html).toContain(KAI_FREE_LIMIT+" AI document credits per month");
  for(const p of PLAN_LIST){
   const card=html.match(new RegExp('<article class="mp-plan[^"]*"><div class="mp-plan-head"><h2>'+p.name+'</h2>[\\s\\S]*?<\\/article>'))?.[0]??"";
   expect(card).toContain("$"+p.price);
   expect(card).toContain('href="/upgrade?plan='+p.id+'"');
   expect(card).toContain("<strong>"+p.documents+"</strong>");
   expect(card).toContain("<strong>"+p.recipients+"</strong>");
   expect(card).toContain("<strong>"+KAI_LIMITS[p.id]+"</strong>");
  }
  expect(html).toContain("@media(max-width:760px)");
  expect(html).not.toContain("See the current prices on the homepage");
 });
});
