import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
const mocks=vi.hoisted(()=>({rows:vi.fn(),where:vi.fn(),values:vi.fn(),update:vi.fn(),send:vi.fn(),resend:vi.fn()}));
vi.mock("./db",()=>({
  getDb:async()=>({select:()=>({from:()=>({where:(condition:unknown)=>{mocks.where(condition);return {limit:mocks.rows}}})}),insert:()=>({values:(value:unknown)=>{mocks.values(value);return {onDuplicateKeyUpdate:mocks.update}}})}),
  sendDocument:mocks.send,resendDocument:mocks.resend,
}));
import { appRouter } from "./routers";
import { defaultWorkspacePreferences } from "../shared/workspacePreferences";
const context=(id=21):TrpcContext=>({user:{id,openId:"test",name:"Test",email:"test@example.com",loginMethod:"google",role:"user",createdAt:new Date(),updatedAt:new Date(),lastSignedIn:new Date()},req:{headers:{},protocol:"https"} as TrpcContext["req"],res:{} as TrpcContext["res"]});
describe("workspace preferences",()=>{
  beforeEach(()=>{vi.resetAllMocks();mocks.rows.mockResolvedValue([]);mocks.update.mockResolvedValue(undefined)});
  it("returns defaults and requires authentication",async()=>{
    expect(await appRouter.createCaller(context()).workspace.preferences()).toEqual(defaultWorkspacePreferences);
    await expect(appRouter.createCaller({...context(),user:null}).workspace.preferences()).rejects.toMatchObject({code:"UNAUTHORIZED"});
  });
  it("persists only authenticated account's profile and leaves security untouched",async()=>{
    mocks.rows.mockResolvedValue([{workspaceName:"Acme",organizationName:"Acme Corp",sendingPaused:true}]);
    expect(await appRouter.createCaller(context(22)).workspace.updateProfile({workspaceName:" Acme ",organizationName:"Acme Corp"})).toEqual({workspaceName:"Acme",organizationName:"Acme Corp",sendingPaused:true});
    expect(mocks.values).toHaveBeenCalledWith({userId:22,workspaceName:"Acme",organizationName:"Acme Corp"});
    expect(mocks.update).toHaveBeenCalledWith({set:{workspaceName:"Acme",organizationName:"Acme Corp"}});
  });
  it("validates names and keeps profile when saving security",async()=>{
    const caller=appRouter.createCaller(context());
    await expect(caller.workspace.updateProfile({workspaceName:" ",organizationName:""})).rejects.toMatchObject({code:"BAD_REQUEST"});
    mocks.rows.mockResolvedValue([{workspaceName:"Acme",organizationName:"Acme Corp",sendingPaused:true}]);
    expect(await caller.workspace.updateSecurity({sendingPaused:true})).toEqual({workspaceName:"Acme",organizationName:"Acme Corp",sendingPaused:true});
    expect(mocks.update).toHaveBeenCalledWith({set:{sendingPaused:true}});
  });
  it("rejects both sending and resending before modifying documents when paused",async()=>{
    mocks.rows.mockResolvedValue([{...defaultWorkspacePreferences,sendingPaused:true}]);
    const caller=appRouter.createCaller(context());
    await expect(caller.documents.send({id:1,recipients:[{name:"Test",email:"test@example.com",signingOrder:1}],fieldAssignments:[]})).rejects.toMatchObject({code:"FORBIDDEN"});
    await expect(caller.documents.resend({id:1})).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(mocks.send).not.toHaveBeenCalled();expect(mocks.resend).not.toHaveBeenCalled();
  });
});
