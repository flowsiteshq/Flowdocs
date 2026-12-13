import { describe, expect, it } from "vitest";
import { clearKaiResume, kaiResumePath, latestKaiResume, readKaiResume, saveKaiResume } from "../client/src/lib/kaiResume";
import { workspaceDraftScope } from "../client/src/lib/workspaceSelection";
function storage(): Storage {
  const values=new Map<string,string>();
  return {get length(){return values.size},clear(){values.clear()},getItem:k=>values.get(k)??null,key:i=>[...values.keys()][i]??null,removeItem:k=>{values.delete(k)},setItem:(k,v)=>{values.set(k,v)}};
}
const thread={mode:"draft" as const,messages:[{role:"user" as const,content:"Create a sample agreement"},{role:"assistant" as const,content:"What terms should I include?"}],input:"Payment terms",workflowId:"00000000-0000-4000-8000-000000000001",completed:true};
describe("Kai resume across navigation and checkout",()=>{
  it("preserves messages and unsent input in the same tab",()=>{
    const store=storage();
    expect(saveKaiResume(1,undefined,thread,store)).toBe(true);
    expect(readKaiResume(1,undefined,store)).toMatchObject(thread);
    expect(latestKaiResume(1,store)?.state).toMatchObject(thread);
    expect(kaiResumePath()).toBe("/kai");
  });
  it("retains pending voice generation context across reload",()=>{
    const store=storage();
    const pending={...thread,completed:false,pendingVoiceDraft:true};
    expect(saveKaiResume(1,undefined,pending,store)).toBe(true);
    expect(readKaiResume(1,undefined,store)).toMatchObject(pending);
  });
  it("isolates account and draft scopes and supports explicit reset",()=>{
    const store=storage();
    saveKaiResume(1,12,thread,store);
    expect(readKaiResume(2,12,store)).toBeNull();
    expect(readKaiResume(1,13,store)).toBeNull();
    expect(readKaiResume(1,undefined,store)).toBeNull();
    expect(latestKaiResume(1,store)?.documentId).toBe(12);
    expect(kaiResumePath(12)).toBe("/kai?document=12");
    clearKaiResume(1,12,store);
    expect(latestKaiResume(1,store)).toBeNull();
  });
  it("reports storage failures and does not pretend there is saved work",()=>{
    const store=storage();store.setItem=()=>{throw Error("blocked")};
    expect(saveKaiResume(1,undefined,thread,store)).toBe(false);
    expect(latestKaiResume(1,store)).toBeNull();
  });
  it("keeps shared-workspace conversations separate from personal conversations",()=>{
    const store=storage(),scope=workspaceDraftScope({id:2,workspaceScopeId:1});
    saveKaiResume(scope,undefined,thread,store);
    expect(latestKaiResume(scope,store)?.state).toMatchObject(thread);
    expect(latestKaiResume(2,store)).toBeNull();
    expect(latestKaiResume(workspaceDraftScope({id:3,workspaceScopeId:1}),store)).toBeNull();
  });
});
