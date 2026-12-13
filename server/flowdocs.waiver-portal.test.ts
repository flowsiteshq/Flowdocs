import {beforeEach,describe,it,expect,vi} from "vitest";
import {MySqlDialect} from "drizzle-orm/mysql-core";
import {defaultWaiverPortal,publicPortalCards,orderedPortalForms,waiverPortalSchema} from "../shared/waiverPortal";
import type {TrpcContext} from "./_core/context";
const mocked=vi.hoisted(()=>({getDb:vi.fn(),validateBrandLogo:vi.fn()}));
vi.mock("./db",()=>({getDb:mocked.getDb}));
vi.mock("./brandKit",()=>({validateBrandLogo:mocked.validateBrandLogo}));
import {waiverPortalRouter} from "./waiverPortal";
const identity={id:10,openId:"qa",name:"QA",email:"qa@example.com",role:"user" as const,loginMethod:"google",createdAt:new Date(),updatedAt:new Date(),lastSignedIn:new Date()};
const ctx=(user:TrpcContext["user"]=identity):TrpcContext=>({user,req:{} as TrpcContext["req"],res:{setHeader:vi.fn()} as unknown as TrpcContext["res"]});
const adult={id:1,title:"Adult waiver",active:true,publicToken:"a".repeat(48),validityDays:365,signerPolicy:"self" as const};
const child={id:2,title:"Child waiver",active:true,publicToken:"b".repeat(48),validityDays:30,signerPolicy:"guardian" as const};
const paused={...adult,id:3,title:"Paused",active:false};
const config={...defaultWaiverPortal("QA Venue"),slug:"qa-venue",published:true,cards:[{formId:2,visible:true,description:"Parent signs",image:null},{formId:1,visible:true,description:"Adults only",image:null}]};
const portal={ownerId:10,slug:config.slug,config,revision:1};
beforeEach(()=>vi.resetAllMocks());
describe("branded waiver portal",()=>{
 it("shows only active and visible waivers, preserving card order and audience",()=>{
  expect(publicPortalCards([adult,child,paused],config).map(c=>c.title)).toEqual(["Child waiver","Adult waiver"]);
  expect(publicPortalCards([adult,child],{...config,cards:[{...config.cards[0],visible:false}],autoInclude:false})).toEqual([]);
  expect(publicPortalCards([adult,child],{...config,cards:[config.cards[0]],autoInclude:true}).map(c=>c.title)).toEqual(["Child waiver","Adult waiver"]);
  expect(publicPortalCards([adult,child],config)[0]).toMatchObject({signerPolicy:"guardian",description:"Parent signs",validityDays:30});
  expect(publicPortalCards([adult],config)[0]).not.toHaveProperty("id");
 });
 it("rejects duplicate cards, invalid slugs, unsafe image and CSS input",()=>{
  expect(waiverPortalSchema.safeParse(config).success).toBe(true);
  for(const bad of [{cards:[config.cards[0],config.cards[0]]},{slug:"../private"},{logo:"javascript:alert(1)"},{banner:"https://tracker.example/test.jpg"},{color:"red; background:url(x)"}]){
   expect(waiverPortalSchema.safeParse({...config,...bad}).success).toBe(false);
  }
 });
 it("requires authentication for editing",async()=>{
  const caller=waiverPortalRouter.createCaller(ctx(null));
  await expect(caller.get()).rejects.toMatchObject({code:"UNAUTHORIZED"});
  await expect(caller.save({config,expectedRevision:0})).rejects.toMatchObject({code:"UNAUTHORIZED"});
 });
 it("public query only reads owner-scoped published forms and never exposes private identifiers",async()=>{
  const where=vi.fn(()=>({orderBy:async()=>[adult,child]}));
  mocked.getDb.mockResolvedValue({select:vi.fn().mockReturnValueOnce({from:()=>({where:async()=>[portal]})}).mockReturnValueOnce({from:()=>({where})})});
  const result=await waiverPortalRouter.createCaller(ctx(null)).publicPage({slug:"qa-venue"});
  expect(result.cards.map(c=>c.title)).toEqual(["Child waiver","Adult waiver"]);
  expect(result).not.toHaveProperty("ownerId");expect(result).not.toHaveProperty("config");
  expect(new MySqlDialect().sqlToQuery((where.mock.calls as any)[0][0]).params).toEqual([10,true]);
 });
 it("refuses access to an unpublished portal",async()=>{
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where:async()=>[{...portal,config:{...config,published:false}}]})})});
  await expect(waiverPortalRouter.createCaller(ctx(null)).publicPage({slug:"qa-venue"})).rejects.toMatchObject({code:"NOT_FOUND"});
 });
 it("rejects other users' form ids and publishing with no available forms",async()=>{
  const transaction=vi.fn();
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where:async()=>[adult]})}),transaction});
  await expect(waiverPortalRouter.createCaller(ctx()).save({config,expectedRevision:0})).rejects.toMatchObject({code:"BAD_REQUEST"});
  await expect(waiverPortalRouter.createCaller(ctx()).save({config:{...config,cards:[],autoInclude:false},expectedRevision:0})).rejects.toMatchObject({code:"BAD_REQUEST"});
  expect(transaction).not.toHaveBeenCalled();
 });
 it("creates a private or published portal for the current owner and preserves the permanent slug",async()=>{
  const values=vi.fn().mockResolvedValue([{}]);
  const tx={select:()=>({from:()=>({where:()=>({for:async()=>[]})})}),insert:()=>({values})};
  mocked.getDb.mockResolvedValue({select:()=>({from:()=>({where:async()=>[adult,child]})}),transaction:async(fn:any)=>fn(tx)});
  expect(await waiverPortalRouter.createCaller(ctx()).save({config,expectedRevision:0})).toMatchObject({revision:1});
  expect(values).toHaveBeenCalledWith({ownerId:10,slug:config.slug,config,revision:1});
  tx.select=()=>({from:()=>({where:()=>({for:async()=>[portal]})})}) as any;
  await expect(waiverPortalRouter.createCaller(ctx()).save({config:{...config,slug:"another-name"},expectedRevision:1})).rejects.toMatchObject({code:"BAD_REQUEST"});
  await expect(waiverPortalRouter.createCaller(ctx()).save({config,expectedRevision:0})).rejects.toMatchObject({code:"CONFLICT"});
 });
 it("keeps order and visibility of explicitly configured forms when new forms arrive",()=>{
  expect(orderedPortalForms([adult,child,paused],config).map(x=>x.card.formId)).toEqual([2,1,3]);
 });
});
