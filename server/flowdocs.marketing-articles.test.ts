import { afterEach,describe,expect,it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { articlePath,articleReadingMinutes,editorialArticles,ARTICLE_PUBLISHED,articlePublishedDate } from "../shared/marketingArticles";
import { marketingPages,allMarketingPages,publicMarketingPaths } from "../shared/marketingLibrary";
import { registerMarketingLibrary,renderMarketingPage,marketingSitemap } from "./marketingLibrary";
let server:Server|undefined;
afterEach(async()=>{if(server){await new Promise<void>(resolve=>server!.close(()=>resolve()));server=undefined}});
describe("FlowDocs editorial library",()=>{
 it("has distinct long-form articles with real public related destinations",()=>{
  expect(editorialArticles.length).toBeGreaterThanOrEqual(18);
  expect(editorialArticles.filter(a=>articlePublishedDate(a)===ARTICLE_PUBLISHED)).toHaveLength(13);
  expect(new Set(editorialArticles.map(a=>a.title)).size).toBe(editorialArticles.length);
  expect(new Set(editorialArticles.map(a=>a.description)).size).toBe(editorialArticles.length);
  expect(new Set(editorialArticles.map(a=>a.slug)).size).toBe(editorialArticles.length);
  for(const a of editorialArticles){
   expect(a.sections.length).toBeGreaterThanOrEqual(4);
   const words=[a.intro,...a.sections.flatMap(s=>s.paragraphs)].join(" ").split(/\s+/).length;
   expect(words).toBeGreaterThan(210);
   expect(a.sections.some(s=>s.checklist?.length)).toBe(true);
   expect(articleReadingMinutes(a)).toBeGreaterThanOrEqual(2);
   for(const [,path] of a.related)expect(publicMarketingPaths).toContain(path);
  }
 });
 it("links every article from the journal, product or topic pages and the sitemap",()=>{
  const hub=renderMarketingPage(marketingPages.find(p=>p.path==="/blog")!);
  for(const a of editorialArticles){
   const path=articlePath(a.slug);
   expect(hub).toContain('href="'+path+'"');
   expect(marketingSitemap()).toContain('<loc>https://myflowdoc.com'+path+'</loc><lastmod>'+articlePublishedDate(a)+'</lastmod>');
   const page=allMarketingPages.find(p=>p.path===a.related[0][1]);
   expect(page).toBeTruthy();
   expect(renderMarketingPage(page!)).toContain('href="'+path+'"');
  }
 });
 it("returns searchable server-rendered articles with unique metadata, navigation and valid structured data",async()=>{
  const app=express();registerMarketingLibrary(app);
  server=app.listen(0);await new Promise<void>(resolve=>server!.once("listening",()=>resolve()));
  const base="http://127.0.0.1:"+(server.address() as AddressInfo).port;
  for(const article of editorialArticles){
   const path=articlePath(article.slug);const r=await fetch(base+path);expect(r.status).toBe(200);
   const html=await r.text();
   expect(html).toContain('<link rel="canonical" href="https://myflowdoc.com'+path+'">');
   expect(html).toContain('aria-label="In this article"');
   expect(html).toContain('Quick checklist');
   expect(html).toContain('id="section-4"');
   expect(html).toContain('href="/blog"');
   const data=html.match(/<script type="application\/ld\+json">(.*?)<\/script>/);
   const schema=JSON.parse(data![1]);
   expect(schema["@type"]).toBe("BlogPosting");
   expect(schema.datePublished).toBe(articlePublishedDate(article));
   expect(schema.dateModified).toBe(articlePublishedDate(article));
   expect(html).toContain('<time datetime="'+articlePublishedDate(article)+'">');
   expect(html).toContain('<meta name="viewport" content="width=device-width,initial-scale=1">');
   for(const [,url] of article.sources??[])expect(html).toContain('href="'+url+'"');
  }
  expect((await fetch(base+"/blog/unknown-article")).status).toBe(404);
 });
});
