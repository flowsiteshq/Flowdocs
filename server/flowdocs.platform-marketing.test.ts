import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
const page=readFileSync(new URL("../client/src/pages/PlatformOverview.tsx",import.meta.url),"utf8");
const styles=readFileSync(new URL("../client/src/pages/platform-overview.css",import.meta.url),"utf8");
const subject=readFileSync(new URL("../client/src/pages/SubjectPages.tsx",import.meta.url),"utf8");
const app=readFileSync(new URL("../client/src/App.tsx",import.meta.url),"utf8");
describe("FlowDocs public platform",()=>{
 it("replaces the legacy placeholder and reuses the homepage header and footer",()=>{
  expect(subject).toContain('export { default as PlatformPage } from "./PlatformOverview"');
  expect(subject).not.toContain("A controlled workspace for every agreement");
  expect(page).toContain("<MarketingHeader/>");
  expect(page).toContain("<MarketingFooter/>");
  expect(app).toContain('path={SUBJECT_ROUTES.platform} component={PlatformPage}');
 });
 it("describes real products and links to functioning workspace routes",()=>{
  for(const label of ["Natural voice conversation","State-aware legal research","Agreement drafting profiles","Document Studio","Electronic signatures","Signature Studio","Brand & Seal Studio","Agreement workspace","FlowDocs Pay","FLOWDOCS WAIVER SUITE"])expect(page).toContain(label);
  for(const href of ["/start","/kai?voice=1","/studio","/documents","/signature-studio","/settings/branding","/dashboard","/pay","/waivers","/security"])expect(page).toContain('"'+href+'"');
  expect(page).toContain("sandbox pilot");
  expect(page).toContain("not legal advice or a compliance guarantee");
  expect(page).toContain("Illustrative workspace preview");
 });
 it("uses existing local product imagery and responsive layout",()=>{
  expect(readFileSync(new URL("../client/public/kai-dashboard.webp",import.meta.url)).subarray(8,12).toString()).toBe("WEBP");
  expect(readFileSync(new URL("../client/public/industry-images/recreation-waivers.webp",import.meta.url)).subarray(8,12).toString()).toBe("WEBP");
  expect(styles).toContain("@media(max-width:540px)");
  expect(styles).toContain(".fp-tools-grid{grid-template-columns:1fr");
 });
});
