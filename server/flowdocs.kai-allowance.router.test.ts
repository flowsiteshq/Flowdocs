import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type {SQL} from "drizzle-orm";
import type {TrpcContext} from "./_core/context";
const mocks=vi.hoisted(()=>({execute:vi.fn(),subscription:vi.fn()}));
vi.mock("./db",()=>({getDb:async()=>({execute:mocks.execute,transaction:async (callback:(tx:{execute:typeof mocks.execute})=>unknown)=>callback({execute:mocks.execute})})}));
vi.mock("./subscriptions",()=>({accountSubscriptionStatus:mocks.subscription}));
import {kaiRouter,kaiResponse} from "./kai";
import {KAI_VOICE_COOLDOWN_MESSAGE,KAI_VOICE_COOLDOWN_SECONDS} from "../shared/kaiVoice";
function caller(authenticated=true){
 const user={id:42,openId:"google:123",name:"Test User",email:"test@example.test",loginMethod:"google",role:"user" as const,createdAt:new Date(),updatedAt:new Date(),lastSignedIn:new Date()};
 return kaiRouter.createCaller({user:authenticated?user:null,req:{headers:{}} as TrpcContext["req"],res:{} as TrpcContext["res"]});
}
const prompt={mode:"draft" as const,workflowId:"00000000-0000-4000-8000-000000000001",messages:[{role:"user" as const,content:"Draft a fictional partnership agreement."}]};
const dialect=new MySqlDialect();
let ledger:{used:number;requests:number;lockId:string|null;busy:number;cooldown:number};
let job:{mode:"draft"|"review"|"help";output:string|null;revisions:number};
function provider(kind:string,reply="Sample agreement"){
 const fn=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({kind,reply})},finish_reason:"stop"}]})});
 vi.stubGlobal("fetch",fn);return fn;
}
describe("Kai document-credit ledger",()=>{
 beforeEach(()=>{
  vi.resetAllMocks();vi.stubEnv("OPENAI_API_KEY","synthetic");vi.stubEnv("KAI_MODEL","synthetic");mocks.subscription.mockResolvedValue({active:false,planId:null});
  ledger={used:0,requests:0,lockId:null,busy:0,cooldown:0};job={mode:"draft",output:null,revisions:0};
  mocks.execute.mockImplementation(async(query:SQL)=>{
    const {sql,params}=dialect.sqlToQuery(query);
    if(sql.startsWith("SELECT used"))return [[ledger]];
    if(sql.startsWith("SELECT mode,output,revisions"))return [[job]];
    if(sql.startsWith("SELECT lockId"))return [[{lockId:ledger.lockId}]];
    if(sql.startsWith("UPDATE kaiCreditUsage SET requests=")){ledger.requests++;ledger.lockId=String(params[0]);}
    if(sql.startsWith("UPDATE kaiCreditUsage SET lockId=NULL"))ledger.lockId=null;
    if(sql.startsWith("UPDATE kaiCreditUsage SET used=used+1"))ledger.used++;
    if(sql.startsWith("UPDATE kaiCreditJobs SET output=")){job.output=String(params[0]);if(sql.includes("revisions=revisions+1"))job.revisions++;}
    return [{affectedRows:1}];
  });
 });
 afterEach(()=>{vi.useRealTimers();vi.unstubAllEnvs();vi.unstubAllGlobals();});
 it("exposes a fresh document allowance, separate from old request usage",async()=>{
  expect(await caller().available()).toEqual({configured:true,limit:3,used:0,tier:"free"});
  expect(dialect.sqlToQuery(mocks.execute.mock.calls[0][0]).sql).toContain("kaiCreditUsage");
 });
 it("routes voice and studio agreement requests through the same knowledge library",async()=>{
  const fetch=provider("clarification","Who are the parties?");
  const messages=[{role:"user" as const,content:"Create an employment contract."}];
  await caller().chat({...prompt,messages,voice:true,action:"generate"});
  const context=JSON.parse(fetch.mock.calls[0][1].body).messages[0].content;
  expect(context).toContain("Employment agreement / offer letter: confirm");
  expect(context).toMatch(/classification/i);
  expect(context).toContain("never claim enforceability or compliance");
  const studio=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify({kind:"clarification",reply:"What kind of property?",questions:["What property is being leased?"]})}}]})});
  vi.stubGlobal("fetch",studio);
  await caller().chat({...prompt,messages:[{role:"user",content:"Commercial lease for a shop"}],action:"generate",studioIntent:"custom"});
  expect(JSON.parse(studio.mock.calls[0][1].body).messages[0].content).toContain("Commercial lease: confirm");
 });
 it("does not charge for questions",async()=>{
  provider("answer","What is the intended business?");
  expect(await caller().chat({...prompt,action:"discuss"})).toMatchObject({charged:false,completed:false});
  expect(ledger.used).toBe(0);
 });
 it("charges one credit only after a complete draft is saved; repeating generate retrieves it",async()=>{
  const fetch=provider("document");
  expect(await caller().chat({...prompt,action:"generate"})).toMatchObject({reply:"Sample agreement",charged:true,completed:true});
  expect(ledger.used).toBe(1);
  expect(await caller().chat({...prompt,action:"generate"})).toMatchObject({reply:"Sample agreement",charged:false,completed:true});
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(ledger.used).toBe(1);
 });
 it("allows a short voice cooldown, while rejecting active concurrent requests and preserving the credit ledger",async()=>{
  ledger.cooldown=1;
  const fetch=provider("document");
  await expect(caller().chat({...prompt,voice:true,action:"generate"})).rejects.toMatchObject({code:"TOO_MANY_REQUESTS",message:KAI_VOICE_COOLDOWN_MESSAGE});
  expect(fetch).not.toHaveBeenCalled();expect(ledger.requests).toBe(0);expect(ledger.used).toBe(0);
  const query=mocks.execute.mock.calls.map(c=>dialect.sqlToQuery(c[0])).find(c=>c.sql.includes("AS cooldown"));
  expect(query?.params[0]).toBe(KAI_VOICE_COOLDOWN_SECONDS);
  ledger.cooldown=0;ledger.busy=1;
  await expect(caller().chat({...prompt,voice:true,action:"generate"})).rejects.toMatchObject({code:"CONFLICT"});
  expect(fetch).not.toHaveBeenCalled();
  ledger.busy=0;
  await expect(caller().chat({...prompt,voice:true,action:"generate"})).resolves.toMatchObject({charged:true,completed:true});
  expect(ledger.used).toBe(1);expect(ledger.requests).toBe(1);
 });
 it("saves a full membership draft requested for signature after a long voice conversation",async()=>{
  const facts=["Example Student and Example Dojo","Martial arts training","Adult student","$149 monthly","12 months","Recurring payment on the 10th"];
  const messages=[...facts.flatMap(content=>[{role:"user" as const,content},{role:"assistant" as const,content:"Got it."}]),{role:"user" as const,content:"First payment today. Make the agreement ready for signature."}];
  const body="Example Student and Example Dojo: training for twelve months at $149 each month, first payment December 11, 2026, subsequent payments on the tenth.";
  const fetch=provider("document",body);
  const request={...prompt,messages,voice:true,action:"generate" as const,localDate:"2026-12-11",signingRequested:true};
  expect(await caller().chat(request)).toMatchObject({kind:"document",completed:true,charged:true});
  const payload=JSON.parse(fetch.mock.calls[0][1].body);
  expect(payload.max_completion_tokens).toBe(4000);
  expect(payload.response_format.json_schema.strict).toBe(true);
  expect(payload.messages[0].content).toContain("2026-12-11");
  expect(payload.messages[0].content).toContain("preparation for signatures");
  expect(payload.messages.slice(1)).toEqual(messages);
  expect(job.output).toBe(body);
  expect(await caller().chat(request)).toMatchObject({completed:true,charged:false});
  expect(ledger.used).toBe(1);expect(fetch).toHaveBeenCalledTimes(1);
 });
 it("accepts a complete tagged draft in one response and reuses it without another charge",async()=>{
  const body="Training Membership Agreement\n1. Parties: Example Student and Example Dojo agree to training for twelve months.\n2. Dues: $149 each month, first payment due today, subsequent payments on the tenth.\n3. Terms: Any additional policies require review and confirmation by both parties.\n4. Signatures: Student and provider must review the draft before signing.";
  const response=(content:string)=>({ok:true,json:async()=>({choices:[{message:{content},finish_reason:"stop"}]})});
  const fetch=vi.fn().mockResolvedValueOnce(response("KAI_RESULT: DOCUMENT\n"+body));
  vi.stubGlobal("fetch",fetch);
  const request={...prompt,action:"generate" as const,voice:true,signingRequested:true};
  expect(await caller().chat(request)).toMatchObject({kind:"document",reply:body,charged:true});
  expect(ledger.used).toBe(1);expect(job.output).toBe(body);expect(fetch).toHaveBeenCalledTimes(1);
  expect(await caller().chat(request)).toMatchObject({charged:false,completed:true});
  expect(fetch).toHaveBeenCalledTimes(1);
 });
 it("rejects a malformed result without charging or making a hidden retry",async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{message:{content:"{unfinished json"},finish_reason:"stop"}]})});
  vi.stubGlobal("fetch",fetch);
  await expect(caller().chat({...prompt,action:"generate",voice:true,signingRequested:true})).rejects.toThrow("No document credit");
  expect(fetch).toHaveBeenCalledTimes(1);expect(ledger.used).toBe(0);expect(job.output).toBeNull();expect(ledger.lockId).toBeNull();
 });
 it("accepts a genuine plain-text clarification without saving or charging",async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{message:{content:"What is the student's full name?"},finish_reason:"stop"}]})});
  vi.stubGlobal("fetch",fetch);
  expect(await caller().chat({...prompt,action:"generate",voice:true})).toMatchObject({kind:"clarification",charged:false,completed:false});
  expect(ledger.used).toBe(0);expect(fetch).toHaveBeenCalledTimes(1);
 });
 it("completes the original voice NDA after clarification without charging twice",async()=>{
  provider("clarification","Is disclosure mutual or one-way?");
  const original="Draft an NDA between Example A and Example B.";
  const messages=[{role:"user" as const,content:original}];
  expect(await caller().chat({...prompt,messages,voice:true,action:"generate"})).toMatchObject({charged:false,completed:false});
  const fetch=provider("document","## Fictional NDA. Example A discloses confidential information to Example B.");
  const followup=[...messages,{role:"assistant" as const,content:"Is disclosure mutual or one-way?"},{role:"user" as const,content:"One-way, protecting Example A's confidential staffing information. Please complete the draft."}];
  expect(await caller().chat({...prompt,messages:followup,voice:true,action:"generate"})).toMatchObject({charged:true,completed:true});
  const sent=JSON.parse(fetch.mock.calls[0][1].body).messages;
  expect(sent.slice(1)).toEqual(followup);expect(sent[0].content).toContain("do not repeat questions already answered");
  expect(ledger.used).toBe(1);
 });
 it("discusses preparation against the saved draft and revises from a spoken answer without another credit",async()=>{
  ledger.used=1;job.output="Existing NDA. Effective date: [Date].";
  const question=provider("clarification","What effective date should I use?");
  const prep=[{role:"user" as const,content:"Let's prepare for signatures."}];
  expect(await caller().chat({...prompt,messages:prep,voice:true,action:"discuss"})).toMatchObject({kind:"clarification",completed:true,charged:false});
  expect(JSON.parse(question.mock.calls[0][1].body).messages[1].content).toContain("Existing NDA");
  const revise=provider("revision","Existing NDA. Effective date: January 1, 2027.");
  const answer=[...prep,{role:"assistant" as const,content:"What effective date should I use?"},{role:"user" as const,content:"January first, 2027."}];
  expect(await caller().chat({...prompt,messages:answer,voice:true,action:"revise"})).toMatchObject({kind:"revision",completed:true,charged:false});
  const context=JSON.parse(revise.mock.calls[0][1].body).messages;
  expect(context.some((m:{role:string;content:string})=>m.role==="assistant"&&m.content==="What effective date should I use?")).toBe(true);
  expect(ledger.used).toBe(1);expect(job.output).toContain("January 1, 2027");
 });
 it("charges one credit for a completed contract review",async()=>{
  job.mode="review";provider("review","Review of sample clauses");
  expect(await caller().chat({...prompt,mode:"review",action:"generate"})).toMatchObject({charged:true,completed:true});
  expect(ledger.used).toBe(1);
 });
 it("does not charge for clarification during generation",async()=>{
  provider("clarification","Who are the parties?");
  expect(await caller().chat({...prompt,action:"generate"})).toMatchObject({charged:false,completed:false});
  expect(ledger.used).toBe(0);
 });
 it("allows a revision of the saved deliverable after credits are exhausted",async()=>{
  ledger.used=3;job.output="Original draft";
  const fetch=provider("revision","Revised draft");
  expect(await caller().chat({...prompt,action:"revise"})).toMatchObject({charged:false,completed:true});
  expect(ledger.used).toBe(3);
  expect(job.output).toBe("Revised draft");
  expect(JSON.parse(fetch.mock.calls[0][1].body).messages[1].content).toContain("Original draft");
 });
 it("rejects new documents when credits are exhausted, while questions stay available",async()=>{
  ledger.used=3;const fetch=provider("answer","A general answer");
  await expect(caller().chat({...prompt,action:"generate"})).rejects.toThrow("monthly AI document credits");
  expect(fetch).not.toHaveBeenCalled();
  await expect(caller().chat({...prompt,action:"discuss"})).resolves.toMatchObject({charged:false});
 });
 it("does not charge on provider failure or incomplete output and releases the lock",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:false}));
  await expect(caller().chat({...prompt,action:"generate"})).rejects.toThrow("No document credit");
  expect(ledger.used).toBe(0);expect(ledger.lockId).toBeNull();
 });
 it("does not charge a truncated response even when the model calls it a document",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:"length",message:{content:JSON.stringify({kind:"document",reply:"Incomplete"})}}]})}));
  await expect(caller().chat({...prompt,action:"generate"})).rejects.toThrow("No document credit");
  expect(ledger.used).toBe(0);expect(job.output).toBeNull();
 });
 it.each([undefined,"custom"] as const)("releases the credit lock after a stalled %s response body and allows an explicit retry",async studioIntent=>{
  vi.useFakeTimers();
  const fetch=vi.fn().mockResolvedValue({ok:true,json:()=>new Promise(()=>{})});vi.stubGlobal("fetch",fetch);
  const request={...prompt,action:"generate" as const,studioIntent};
  const assertion=expect(caller().chat(request)).rejects.toThrow("reached the time limit");
  await vi.advanceTimersByTimeAsync(22_001);await assertion;
  expect(ledger.used).toBe(0);expect(job.output).toBeNull();expect(ledger.lockId).toBeNull();expect(fetch).toHaveBeenCalledTimes(1);
  const content=studioIntent?{kind:"document",title:"Fictional services",reason:"Provided terms",reply:"## Parties\nExample A provides the stated services to Example B.",signers:[{role:"Client",fields:["signature"]}]}:{kind:"document",reply:"Fictional agreement based on the supplied terms."};
  fetch.mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify(content)}}]})});
  await expect(caller().chat(request)).resolves.toMatchObject({charged:true,completed:true});
  expect(ledger.used).toBe(1);expect(fetch).toHaveBeenCalledTimes(2);
  await expect(caller().chat(request)).resolves.toMatchObject({charged:false,completed:true});
  expect(ledger.used).toBe(1);expect(fetch).toHaveBeenCalledTimes(2);
 });
 it("shares one creation deadline across successful research and a stalled draft",async()=>{
  vi.useFakeTimers();
  const research={status:"completed",output:[{type:"web_search_call",status:"completed"},{type:"message",content:[{type:"output_text",text:"Review official service agreement requirements and applicability before using the document.",annotations:[{type:"url_citation",url:"https://virginia.gov/",title:"Official Virginia source"}]}]}]};
  const fetch=vi.fn().mockImplementationOnce(()=>new Promise(resolve=>setTimeout(()=>resolve({ok:true,json:async()=>research}),7000))).mockResolvedValue({ok:true,json:()=>new Promise(()=>{})});
  vi.stubGlobal("fetch",fetch);
  const assertion=expect(caller().chat({...prompt,action:"generate",jurisdictionState:"VA",messages:[{role:"user",content:"A fictional services agreement."}]})).rejects.toThrow("reached the time limit");
  await vi.advanceTimersByTimeAsync(25_001);await assertion;
  expect(ledger.used).toBe(0);expect(job.output).toBeNull();expect(ledger.lockId).toBeNull();expect(fetch).toHaveBeenCalledTimes(2);
 });
 it("does not let discussion or revision return a new billable deliverable",()=>{
  expect(()=>kaiResponse(JSON.stringify({kind:"document",reply:"Draft"}),"discuss","draft")).toThrow();
  expect(()=>kaiResponse(JSON.stringify({kind:"document",reply:"Draft"}),"revise","draft")).toThrow();
 });
 it("enforces a fair use request cap without deducting credits",async()=>{
  ledger.requests=45;const fetch=provider("answer");
  await expect(caller().chat({...prompt,action:"discuss"})).rejects.toThrow("fair-use");
  expect(fetch).not.toHaveBeenCalled();expect(ledger.used).toBe(0);
 });
 it("does not charge for a matching starter recommendation or missing custom details",async()=>{
  const result={kind:"template",templateId:"service",title:"Example services",reason:"Matches the described services",answers:{fees:"$500"},questions:["Who is the provider?"],signers:[{role:"Client",fields:["signature","date"]}]};
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(result)},finish_reason:"stop"}]})}));
  const one=await caller().chat({...prompt,action:"generate",studioIntent:"smart"});
  expect(one).toMatchObject({charged:false,completed:false,studioResult:{kind:"template",templateId:"service"}});
  expect(ledger.used).toBe(0);expect(job.output).toBeNull();
  const incomplete={kind:"document",title:"Custom draft",reason:"Custom terms",reply:"## Parties\n[Client name]",signers:[{role:"Client",fields:["signature"]}]};
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(incomplete)},finish_reason:"stop"}]})}));
  expect(await caller().chat({...prompt,action:"generate",studioIntent:"custom"})).toMatchObject({charged:false,completed:false,studioResult:{kind:"clarification"}});
  expect(ledger.used).toBe(0);expect(job.output).toBeNull();
 });
 it("charges one credit for a completed custom draft and reuses cached body without duplicate charge",async()=>{
  const result={kind:"document",title:"Example agreement",reason:"Custom terms",reply:"## Parties\nExample A and Example B",signers:[{role:"Provider",fields:["signature"]},{role:"Client",fields:["signature"]}]};
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(result)},finish_reason:"stop"}]})});
  vi.stubGlobal("fetch",fetch);
  expect(await caller().chat({...prompt,action:"generate",studioIntent:"custom"})).toMatchObject({charged:true,completed:true,studioResult:result});
  expect(job.output).toBe(result.reply);expect(ledger.used).toBe(1);
  expect(await caller().chat({...prompt,action:"generate",studioIntent:"custom"})).toMatchObject({charged:false,completed:true,reply:result.reply});
  expect(fetch).toHaveBeenCalledTimes(1);expect(ledger.used).toBe(1);
 });
 it("researches the selected state and exact agreement type before generating, without sending private facts to search",async()=>{
  const research={status:"completed",output:[{type:"web_search_call",status:"completed"},{type:"message",content:[{type:"output_text",text:"Review current official state requirements, applicability and mandatory contract notices.",annotations:[{type:"url_citation",url:"https://maryland.gov/",title:"Official Maryland source"}]}]}]};
  const fn=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>research}).mockResolvedValueOnce({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify({kind:"document",reply:"Fictional membership agreement for confidential Example Student."})}}]})});
  vi.stubGlobal("fetch",fn);
  const result=await caller().chat({...prompt,action:"generate",voice:true,jurisdictionState:"MD",messages:[{role:"user",content:"Martial arts membership agreement for PRIVATE PERSON, email private@example.test."}]});
  expect(result).toMatchObject({charged:true,stateReviewUnavailable:false,stateReview:{state:"MD",agreementProfileId:"membership",category:"membership"}});
  const search=JSON.parse(fn.mock.calls[0][1].body);
  expect(search.input).toContain("Membership / enrollment agreement");
  expect(JSON.stringify(search)).not.toContain("PRIVATE PERSON");
  expect(JSON.stringify(search)).not.toContain("private@example.test");
  expect(JSON.parse(fn.mock.calls[1][1].body).messages[0].content).toContain("CURRENT OFFICIAL-SOURCE RESEARCH FOR REVIEW");
 });
 it("does not charge for a state-specific draft when current official-source research fails",async()=>{
  const fn=vi.fn().mockResolvedValue({ok:false,status:503,json:async()=>({})});vi.stubGlobal("fetch",fn);
  const result=await caller().chat({...prompt,action:"generate",jurisdictionState:"AK",messages:[{role:"user",content:"Commercial lease for a fictional property."}]});
  expect(result).toMatchObject({kind:"clarification",completed:false,charged:false,stateReviewUnavailable:true});
  expect(ledger.used).toBe(0);expect(fn).toHaveBeenCalledTimes(1);
 });
 it("runs public state-law research with the existing request cap, without charging a document credit or sending user text",async()=>{
  job.mode="help";
  const fn=vi.fn().mockResolvedValue({ok:true,json:async()=>({status:"completed",output:[{type:"web_search_call",status:"completed"},{type:"message",content:[{type:"output_text",text:"Review applicable Maryland law against the agreement type and mandatory notices.",annotations:[{type:"url_citation",url:"https://oag.maryland.gov/",title:"Maryland Attorney General"}]}]}]})});vi.stubGlobal("fetch",fn);
  const result=await caller().chat({mode:"help",action:"discuss",stateResearch:{state:"MD",category:"membership"},messages:[{role:"user",content:"PRIVATE TEST RECORD THAT MUST NOT BE SENT TO SEARCH"}]});
  expect(result).toMatchObject({charged:false,completed:false,stateReview:{state:"MD",category:"membership"}});
  expect(JSON.stringify(fn.mock.calls[0][1])).not.toContain("PRIVATE TEST RECORD");
  expect(ledger.used).toBe(0);expect(ledger.lockId).toBeNull();
 });
 it("extracts notes into allowed existing template fields without consuming a document credit",async()=>{
  const fn=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify({answers:{duration:"Three years",other:"Not requested"},questions:[]})}}]})});vi.stubGlobal("fetch",fn);
  const r=await caller().chat({mode:"draft",action:"discuss",studioFill:{templateId:"nda",keys:["duration"]},messages:[{role:"user",content:"Confidentiality should last three years."}]});
  expect(r).toMatchObject({charged:false,completed:false,fillResult:{answers:{duration:"Three years"}}});
  expect(ledger.used).toBe(0);expect(ledger.lockId).toBeNull();expect(job.output).toBeNull();
 });
 it("carries the original prompt into a later clarification without recharging or changing confirmed fields",async()=>{
  const fn=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify({answers:{parties:"Example A and Example B exchange confidential information to evaluate a partnership."},questions:[]})}}]})});vi.stubGlobal("fetch",fn);
  const original="Example A and Example B are evaluating a partnership.";
  const followup="Both will disclose.";
  const r=await caller().chat({mode:"draft",action:"discuss",studioFill:{templateId:"nda",keys:["parties"]},messages:[{role:"user",content:original},{role:"user",content:followup}]});
  expect(r).toMatchObject({charged:false,completed:false,fillResult:{answers:{parties:expect.stringContaining("Example A and Example B")}}});
  const sent=JSON.parse(fn.mock.calls[0][1].body).messages;
  expect(sent.slice(1)).toEqual([{role:"user",content:original},{role:"user",content:followup}]);
  expect(ledger.used).toBe(0);
 });
 it("keeps every supplied concierge correction with the canonical draft on a free revision",async()=>{
  ledger.used=3;job.output="Original NDA between Example A and Example B.";
  const fetch=provider("revision","## NDA\nExample A and Example B protect training information for three years.");
  const messages=[{role:"user" as const,content:"Keep the parties Example A and Example B."},{role:"assistant" as const,content:"What information is protected?"},{role:"user" as const,content:"Training information."},{role:"assistant" as const,content:"How long?"},{role:"user" as const,content:"Three years."}];
  const result=await caller().chat({...prompt,messages,action:"revise",concierge:true});
  expect(result).toMatchObject({charged:false,completed:true,kind:"revision"});
  const payload=JSON.parse(fetch.mock.calls[0][1].body);
  expect(payload.messages[1].content).toContain("Original NDA");
  expect(payload.messages.slice(2)).toEqual(messages);
  expect(ledger.used).toBe(3);
 });
 it("uses structured concierge metadata and charges the same workflow only once",async()=>{
  const content={kind:"document",reply:"## Purpose\nExample A and Example B agree to the supplied terms.\n\n## Signatures\nSignature: __________",concierge:{title:"Example NDA",signers:[{name:"Alex Example",email:"alex@example.test"}]}};
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify(content)}}]})});vi.stubGlobal("fetch",fetch);
  const result=await caller().chat({...prompt,concierge:true,action:"generate",localDate:"2026-12-13",signingRequested:true});
  expect(result).toMatchObject({charged:true,concierge:content.concierge});
  expect(JSON.parse(fetch.mock.calls[0][1].body).response_format.json_schema).toMatchObject({strict:true,name:"kai_concierge_result"});
  expect(JSON.parse(fetch.mock.calls[0][1].body).messages[0].content).toContain("local calendar date is 2026-12-13");
  expect(JSON.parse(fetch.mock.calls[0][1].body).messages[0].content).toContain("The user requests signature preparation");
  expect(await caller().chat({...prompt,concierge:true,action:"generate"})).toMatchObject({charged:false,reply:content.reply});
  expect(ledger.used).toBe(1);expect(fetch).toHaveBeenCalledTimes(1);
 });
 it("returns a conversational concierge answer without creating or billing a document",async()=>{
  provider("answer","I can help with the same document. Tell me what it should cover.");
  const result=await caller().chat({...prompt,concierge:true,action:"generate"});
  expect(result).toMatchObject({kind:"answer",completed:false,charged:false});
  expect(ledger.used).toBe(0);expect(job.output).toBeNull();
 });
 it("turns unresolved concierge document fields into a no-charge clarification",async()=>{
  provider("document","## NDA\nExample A shares information with [Counterparty name].");
  const result=await caller().chat({...prompt,concierge:true,action:"generate"});
  expect(result).toMatchObject({kind:"clarification",completed:false,charged:false});
  expect(result.reply).toContain("Counterparty name");
  expect(ledger.used).toBe(0);expect(job.output).toBeNull();
 });
 it("requests JSON-object mode for Studio recommendations instead of unchecked prose",async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:JSON.stringify({kind:"clarification",reply:"Who is the other party?",questions:["Who is the other party?"]})}}]})});vi.stubGlobal("fetch",fetch);
  await caller().chat({...prompt,action:"generate",studioIntent:"smart"});
  expect(JSON.parse(fetch.mock.calls[0][1].body).response_format).toEqual({type:"json_object"});
  expect(ledger.used).toBe(0);
 });
 it("does not expose AI access to unauthenticated visitors",async()=>{
  await expect(caller(false).chat(prompt)).rejects.toThrow();
  expect(mocks.execute).not.toHaveBeenCalled();
 });
});
