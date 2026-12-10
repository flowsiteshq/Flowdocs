import { describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { defaultBrandKit,brandKitSchema } from "../shared/brandKit";
import { buildStudioPdf } from "./studioPdf";
import { validateBrandLogo } from "./brandKit";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const mocks=vi.hoisted(()=>({rows:vi.fn(),values:vi.fn(),update:vi.fn()}));
vi.mock("./db",()=>({getDb:async()=>({select:()=>({from:()=>({where:()=>({limit:mocks.rows})})}),insert:()=>({values:(v:unknown)=>{mocks.values(v);return {onDuplicateKeyUpdate:mocks.update}}})})}));
const context={user:{id:21,openId:"test",name:"Test",email:"test@example.com",loginMethod:"google",role:"user",createdAt:new Date(),updatedAt:new Date(),lastSignedIn:new Date()},req:{headers:{},protocol:"https"},res:{}} as TrpcContext;
const logo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAC0lEQVR4nGNgwAUAABoAAbw84EEAAAAASUVORK5CYII=";
describe("workspace brand kit",()=>{
  it("defaults to no branding and validates enabled fields",()=>{
    expect(brandKitSchema.parse(defaultBrandKit)).toEqual(defaultBrandKit);
    expect(brandKitSchema.safeParse({...defaultBrandKit,showLogo:true}).success).toBe(false);
    expect(brandKitSchema.safeParse({...defaultBrandKit,showSeal:true}).success).toBe(false);
  });
  it("accepts validated raster images but rejects markup and malformed uploads",async()=>{
    await expect(validateBrandLogo(logo)).resolves.toBeUndefined();
    await expect(validateBrandLogo("data:image/svg+xml;base64,PHN2Zz4=")).rejects.toThrow();
    await expect(validateBrandLogo("data:image/png;base64,AAAA")).rejects.toThrow();
  });
  it("uses saved opt-in branding when generating a new PDF",async()=>{
    const kit={...defaultBrandKit,companyName:"Example Studio",monogram:"ES",showSeal:true,showLogo:true,logo};
    const result=await buildStudioPdf("Proposal","## Terms\nSample",kit);
    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(1);
    expect(result.bytes.length).toBeGreaterThan((await buildStudioPdf("Proposal","## Terms\nSample")).bytes.length);
  });
  it("requires authentication and persists only the caller's account",async()=>{
    mocks.rows.mockResolvedValue([]);mocks.update.mockResolvedValue(undefined);
    await expect(appRouter.createCaller({...context,user:null}).brandKit.get()).rejects.toMatchObject({code:"UNAUTHORIZED"});
    await expect(appRouter.createCaller(context).brandKit.get()).resolves.toEqual(defaultBrandKit);
    const kit={...defaultBrandKit,companyName:"Example Studio",monogram:"ES",showSeal:true};
    await expect(appRouter.createCaller(context).brandKit.save(kit)).resolves.toEqual(kit);
    expect(mocks.values).toHaveBeenCalledWith({userId:21,...kit});
  });
});

import { sealBorders, curvedLetters, sealPath } from "../shared/brandKit";
describe("seal design collection",()=>{
  it("preserves compatibility with existing saved branding options",()=>{
    const legacy={companyName:"Example",monogram:"EX",color:"navy",style:"round",showLogo:false,showSeal:true,logo:null};
    expect(brandKitSchema.parse(legacy)).toMatchObject({border:"double",curvedText:false,sealCenter:"monogram",establishedYear:""});
  });
  it("validates a real established year and requires a logo for logo center",()=>{
    expect(brandKitSchema.safeParse({...defaultBrandKit,establishedYear:"2099"}).success).toBe(false);
    expect(brandKitSchema.safeParse({...defaultBrandKit,establishedYear:"2017"}).success).toBe(true);
    expect(brandKitSchema.safeParse({...defaultBrandKit,sealCenter:"logo"}).success).toBe(false);
  });
  it("creates distinct vector paths with bounded coordinates and circular letters",()=>{
    const simple=sealBorders({style:"round",border:"single"});
    const braided=sealBorders({style:"round",border:"braided"});
    expect(braided.length).toBeGreaterThan(simple.length);
    expect(sealPath(braided[0])).toMatch(/^M.* Z$/);
    expect(curvedLetters("EXAMPLE").every(g=>g.x>=0&&g.x<=200&&g.y>=0&&g.y<=200)).toBe(true);
  });
  it("renders braided round logo and red stamp variants in a real PDF",async()=>{
    for(const kit of [
      {...defaultBrandKit,companyName:"Example Studio",establishedYear:"2017",sealCenter:"logo" as const,logo,showSeal:true,border:"braided" as const},
      {...defaultBrandKit,companyName:"Example Studio",monogram:"ES",establishedYear:"2017",style:"stamp" as const,color:"red" as const,showSeal:true,border:"scalloped" as const}
    ]){
      const result=await buildStudioPdf("Proposal","Sample terms",kit);
      expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(1);
    }
  });
});
