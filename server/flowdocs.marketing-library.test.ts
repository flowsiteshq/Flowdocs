import { afterEach, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { marketingGroups, marketingFooterGroups, marketingPages, allMarketingPages, guideMarketingPages, publicMarketingPaths } from "../shared/marketingLibrary";
import { marketingFooterHtml, marketingSitemap, registerMarketingLibrary, renderMarketingPage } from "./marketingLibrary";
let server: Server | undefined;
afterEach(async()=>{if(server){await new Promise<void>(resolve=>server!.close(()=>resolve()));server=undefined}});
describe("Public FlowDocs marketing library",()=>{
 it("provides an original, unique page for every new footer destination",()=>{
   expect(marketingGroups).toHaveLength(11);
   expect(marketingPages.length).toBeGreaterThanOrEqual(50);
   expect(new Set(marketingPages.map(p=>p.path)).size).toBe(marketingPages.length);
   expect(new Set(marketingPages.map(p=>p.title)).size).toBe(marketingPages.length);
   expect(new Set(marketingPages.map(p=>p.description)).size).toBe(marketingPages.length);
   for(const page of marketingPages){
     expect(page.sections.length).toBeGreaterThanOrEqual(3);
     expect(page.sections.map(s=>s[1]).join(" ").length).toBeGreaterThan(300);
     expect(marketingFooterGroups.find(g=>g.group===page.group)?.links.map(l=>l.path)).toContain(page.path);
     expect(marketingFooterHtml()).toContain('href="'+page.path+'"');
   }
 });
 it("serves real readable HTML, canonical metadata, breadcrumb data and crawlable links",async()=>{
   const app=express();registerMarketingLibrary(app);
   server=app.listen(0);await new Promise<void>(resolve=>server!.once("listening",()=>resolve()));
   const base="http://127.0.0.1:"+(server.address() as AddressInfo).port;
   expect(guideMarketingPages).toHaveLength(13);
   for(const page of allMarketingPages){
     const response=await fetch(base+page.path);
     expect(response.status).toBe(200);
     const html=await response.text();
     if(page.path==="/solutions/industries"){expect(response.headers.get("cache-control")).toContain("must-revalidate");expect(response.headers.get("cdn-cache-control")).toBe("no-store");expect(html).toContain('id="flowdocs-industries-layout"');}
     expect(html).toContain('<link rel="canonical" href="https://myflowdoc.com'+page.path+'">');
     expect(html).toContain('<meta name="description"');
     expect(html).toContain('<h1>');
     expect(html).toContain('BreadcrumbList');
     expect(html).toContain('aria-label="Explore FlowDocs"');
     expect(html).not.toContain('<div id="root"></div>');
   }
   const missing=await fetch(base+"/products/not-a-real-page");
   expect(missing.status).toBe(404);
   expect((await fetch(base+"/sitemap.xml")).headers.get("content-type")).toContain("xml");
   expect(await (await fetch(base+"/robots.txt")).text()).toContain("Sitemap: https://myflowdoc.com/sitemap.xml");
 });
 it("includes all public pages and excludes the private workspace from the sitemap",()=>{
   const sitemap=marketingSitemap();
   for(const path of publicMarketingPaths)expect(sitemap).toContain('<loc>https://myflowdoc.com'+path+'</loc>');
   for(const path of ["/documents","/dashboard","/sign/","/settings","/pay","/login"])expect(sitemap).not.toContain('<loc>https://myflowdoc.com'+path);
 });
 it("gives the free tools their own functional form and preview",()=>{
   const invoice=renderMarketingPage(marketingPages.find(p=>p.path==="/tools/invoice-generator")!);
   expect(invoice).toContain('id="invoice-form"');
   expect(invoice).toContain('id="invoice-total"');
   expect(invoice).toContain('Print / save invoice as PDF');
   const sig=renderMarketingPage(marketingPages.find(p=>p.path==="/tools/signature-generator")!);
   expect(sig).toContain('id="signature-preview"');
   expect(sig).toContain('id="signature-download"');
   expect(sig).toContain('src="/marketing-tools.js"');
 });
});
