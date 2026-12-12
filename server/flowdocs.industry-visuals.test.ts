import { readFileSync,statSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { industryVisuals,marketingVisual,editorialVisual } from "../shared/industryVisuals";
import { marketingPages,publicMarketingPaths } from "../shared/marketingLibrary";
import { editorialArticles } from "../shared/marketingArticles";
import { renderMarketingPage,renderEditorialArticle } from "./marketingLibrary";
describe("People-first public marketing visuals",()=>{
 it("uses sixteen distinct local optimized images with public industry destinations",()=>{
  expect(industryVisuals).toHaveLength(16);
  expect(new Set(industryVisuals.map(v=>v.image)).size).toBe(16);
  for(const v of industryVisuals){
   expect(publicMarketingPaths).toContain(v.href);
   expect(v.alt).toContain("Illustration");
   const path=new URL("../client/public"+v.image,import.meta.url);
   expect(statSync(path).size).toBeLessThan(150000);
   expect(readFileSync(path).subarray(8,12).toString()).toBe("WEBP");
  }
 });
 it("puts a relevant image on each industry page and exposes a sixteen-card hub",()=>{
  for(const v of industryVisuals){
   const p=marketingPages.find(p=>p.path===v.href)!;
   expect(marketingVisual(p.path,p.group)?.id).toBe(v.id);
   const html=renderMarketingPage(p);
   expect(html).toContain('src="'+v.image+'"');
   expect(html).toContain("Illustrative industry scenario");
  }
  const hub=renderMarketingPage(marketingPages.find(p=>p.path==="/solutions/industries")!);
  for(const v of industryVisuals){expect(hub).toContain('href="'+v.href+'"');expect(hub).toContain('src="'+v.image+'"')}
  expect(hub).toContain("not actual FlowDocs customers or endorsements");
 });
 it("replaces the industries directory with a dedicated branded visual experience",()=>{
  const hub=renderMarketingPage(marketingPages.find(p=>p.path==="/solutions/industries")!);
  expect(hub).toContain("Different businesses.");
  expect(hub).toContain('class="mi-mosaic"');
  expect(hub).toContain('id="industry-directory"');
  expect(hub).toContain('href="/workflow">How it works');
  expect(hub).toContain('href="/waivers"');
  expect(hub).toContain('href="/kai?voice=1"');
  expect((hub.match(/<article class="mi-card mi-card-/g)??[]).length).toBe(16);
  expect(industryVisuals.every(v=>v.image.endsWith("-v2.webp"))).toBe(true);
  expect(hub).toContain("Membership enrollment");
  expect(hub).toContain("Lease drafts for review");
  expect(hub).toContain("Statements of work");
  expect(hub).toContain('id="activity-industries"');
  expect(hub).toContain('id="business-industries"');
  for(const id of ["martial-arts","gymnastics","dance-studios","cheerleading","swim-schools","summer-camps","trampoline-parks","skating-rinks","climbing-centers"]){
   const path="/solutions/industries/"+id;
   const page=marketingPages.find(p=>p.path===path)!;
   expect(page).toBeDefined();expect(publicMarketingPaths).toContain(path);
   expect(hub).toContain('href="'+path+'"');
   expect(renderMarketingPage(page)).toContain('/industry-images/'+id+'-v2.webp');
  }
 });
 it("shares the hero equally among all sixteen industries using lightweight linked tiles",()=>{
  const hub=renderMarketingPage(marketingPages.find(p=>p.path==="/solutions/industries")!);
  const mosaic=hub.match(/<div class="mi-mosaic"[^>]*>([\s\S]*?)<\/div>/)?.[1]??"";
  expect((mosaic.match(/class="mi-mosaic-item"/g)??[]).length).toBe(16);
  for(const v of industryVisuals){
   const tile=v.image.replace("-v2.webp","-tile.webp");
   expect(mosaic).toContain('src="'+tile+'"');
   expect(mosaic).toContain('href="'+v.href+'"');
   expect(statSync(new URL("../client/public"+tile,import.meta.url)).size).toBeLessThan(35000);
  }
  expect(hub).toContain("grid-template-columns:repeat(4,minmax(0,1fr))");
  expect(hub).not.toContain(".mi-mosaic-0");
 });
 it("ships the Industries layout inline so a stale shared CSS file cannot remove the design",()=>{
  const hub=renderMarketingPage(marketingPages.find(p=>p.path==="/solutions/industries")!);
  expect(hub).toContain('href="/marketing-library.css?v=20261212-2"');
  const style=hub.match(/<style id="flowdocs-industries-layout">([\s\S]*?)<\/style>/)?.[1];
  expect(style).toContain(".mi-hero{");
  expect(style).toContain(".mi-mosaic{display:grid");
  expect(style).toContain(".mi-directory{display:grid");
  expect(style).toContain("@media(max-width:540px)");
  expect(style).toContain(".mi-waiver-photo{background:url");
 });
 it("selects editorial photography, without disrupting the free tools",()=>{
  for(const a of editorialArticles){
   const visual=editorialVisual(a.category,a.related);
   expect(industryVisuals.includes(visual)).toBe(true);
   expect(renderEditorialArticle(a)).toContain('src="'+visual.image+'"');
  }
  expect(marketingVisual("/tools/invoice-generator","Free tools")).toBeUndefined();
  expect(renderMarketingPage(marketingPages.find(p=>p.path==="/tools/invoice-generator")!)).toContain('id="invoice-form"');
 });
});
