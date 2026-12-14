/**
 * Rendered concierge continuity regressions. LOCALHOST + SYNTHETIC APIs ONLY.
 * FLOWDOCS_TEST_START_VITE=1 FLOWDOCS_TEST_BASE_URL=http://127.0.0.1:3104 \
 *   CHROMIUM_EXECUTABLE=/tmp/chromium node qa/concierge-browser.mjs
 * No real AI, microphone, voice provider, email, signature or payment calls.
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import { randomUUID } from "node:crypto";
import superjson from "superjson";
import { PDFDocument } from "pdf-lib";

const require=createRequire(import.meta.url);
let chromium;
try{({chromium}=require("playwright"));}catch{const modules=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;if(!modules)throw Error("Provide Playwright or CODEX_PRIMARY_RUNTIME_NODE_MODULES.");({chromium}=createRequire(path.join(modules,"package.json"))("playwright"));}
const base=new URL(process.env.FLOWDOCS_TEST_BASE_URL||"http://127.0.0.1:3104");
assert(["127.0.0.1","localhost","[::1]"].includes(base.hostname),"This synthetic harness only permits localhost.");
const output=process.env.FLOWDOCS_TEST_OUTPUT||"/tmp/flowdocs-concierge-browser";
await mkdir(output,{recursive:true});
const pdf=await PDFDocument.create();pdf.addPage().drawText("Synthetic concierge PDF — no real agreement.");
const pdfBytes=Buffer.from(await pdf.save());
const now=new Date("2026-12-13T20:00:00Z"),legacyWorkflow="11111111-1111-4111-8111-111111111111";
const combinedSignerPrompt="Use Avery Chen, avery.chen@example.invalid, and Morgan Lee, morgan.lee@example.invalid, as the signers and print their full names on the signature page.";
const combinedSigners=[{name:"Avery Chen",email:"avery.chen@example.invalid"},{name:"Morgan Lee",email:"morgan.lee@example.invalid"}];
let actorId=901,ownerId=901,credits=0,nextDocumentId=9701,failNextTurn=false;
let delayNextInputSave=false,inputSaveWaiting=false,holdNextTurn=false,releaseHeldTurn,delayNextPreparedDetail=false;
const sessions=new Map(),documents=new Map(),turnCache=new Map();
const calls=[],unexpected=[],errors=[],checks=[];
const scope=()=>`${actorId}:${ownerId}`;
const result=data=>({result:{data:superjson.serialize(data)}});
const fail=(message,procedure,code="INTERNAL_SERVER_ERROR")=>({error:superjson.serialize({message,code:-32603,data:{code,httpStatus:code==="CONFLICT"?409:500,path:procedure}})});
const scopedSessions=()=>Array.from(sessions.values()).filter(s=>s._scope===scope());
const publicSession=s=>{if(!s)return null;const {_scope,...rest}=s;return structuredClone(rest);};
const storeSession=s=>{sessions.set(s.id,s);return publicSession(s);};
function newSession(input={}){
 const prior=input.legacy||{};
 return {id:randomUUID(),workflowId:input.workflowId||randomUUID(),version:0,mode:input.mode||prior.mode||"draft",documentId:input.documentId||null,status:"collecting",completed:false,creditUsed:false,updatedAt:now.toISOString(),lastError:null,messages:prior.messages||[],input:prior.input||"",title:prior.title||"",body:prior.body||"",signers:prior.signers||[],signingRequested:!!prior.signingRequested,jurisdictionState:prior.jurisdictionState,_scope:scope()};
}
function getSession(id){const s=sessions.get(id);return s?._scope===scope()?s:null;}
function saveDocument(session){
 if(!session.documentId)session.documentId=nextDocumentId++;
 documents.set(session.documentId,{ownerId,title:session.title,body:session.body,signers:session.status==="prepared"?session.signers:[]});
}
function documentDetail(id){
 const doc=documents.get(id)||{title:"Synthetic draft",body:"",signers:[]};
 return {document:{id,ownerId,title:doc.title,status:"draft",fileKey:`${ownerId}/documents/${id}/studio-test.pdf`,fileUrl:`/api/documents/${id}/pdf`,pageCount:1,signingMode:"parallel",draftSigners:doc.signers.map(s=>({role:s.name})),createdAt:now,updatedAt:now},recipients:doc.signers.map((s,i)=>({...s,id:id*10+i,documentId:id,signingOrder:i+1,status:"pending"})),fields:doc.signers.flatMap((_,i)=>[{id:id*100+i*2,documentId:id,fieldType:"signature",label:"Signature",page:1,x:9,y:40+i*17,width:320,height:46,isRequired:true,draftSignerOrder:i+1,recipientId:null},{id:id*100+i*2+1,documentId:id,fieldType:"date",label:"Date signed",page:1,x:67,y:40+i*17,width:138,height:46,isRequired:true,draftSignerOrder:i+1,recipientId:null}]),events:[]};
}
function respond(procedure,input,headers){
 calls.push({procedure,input:structuredClone(input),scope:scope(),header:headers["x-flowdocs-workspace"]});
 switch(procedure){
  case "auth.me":return result({id:actorId,workspaceScopeId:ownerId,openId:`google:synthetic-${actorId}`,name:"QA Executive",email:"executive@example.invalid",loginMethod:"google",role:"user",createdAt:now,updatedAt:now,lastSignedIn:now});
  case "team.current":return result({ownerId,role:actorId===ownerId?"owner":"member",ownerName:"QA Owner",canManageTeam:actorId===ownerId,canManageSettings:actorId===ownerId});
  case "team.workspaces":return result({selectedOwnerId:ownerId,choices:[{ownerId:actorId,name:"QA personal workspace",role:"owner"},...(ownerId!==actorId?[{ownerId,name:"QA shared workspace",role:"member"}]:[])]});
  case "workspace.preferences":return result({workspaceName:"QA workspace",organizationName:"MyDojo",senderName:"QA Executive",replyToEmail:"executive@example.invalid",onboardingDismissed:true,sendingPaused:false});
  case "brandKit.get":return result({companyName:"MyDojo",monogram:"MD",color:"navy",style:"round",establishedYear:"",curvedText:false,border:"double",sealCenter:"monogram",showLogo:false,showSeal:false,logo:null});
  case "subscriptions.status":return result({active:true,planId:"business",usage:{sent:0,limit:150}});
  case "subscriptions.ownerTest":return result(false);
  case "subscriptions.trial":return result({eligible:false,limit:3,remaining:0,recipients:2});
  case "kai.available":return result({configured:true,limit:250,used:credits,tier:"business"});
  case "notifications.list":case "templates.list":return result([]);
  case "contacts.list":return result([{id:951,name:"Alex Example",email:"alex@example.invalid",company:"Example Supplier"}]);
  case "documents.list":return result(Array.from(documents).filter(([,doc])=>doc.ownerId===ownerId).map(([id])=>documentDetail(id).document));
  case "kaiVoice.naturalStatus":return result({available:false});
  case "kaiConcierge.recent":return result(scopedSessions().slice().reverse().map(publicSession));
  case "kaiConcierge.open":{
   let s=!input?.new?scopedSessions().find(s=>input?.id?s.id===input.id:input?.workflowId?s.workflowId===input.workflowId:input?.documentId?s.documentId===input.documentId:false):null;
   if(!s&&!input?.new&&!input?.id&&!input?.workflowId&&!input?.documentId&&!input?.legacy)s=scopedSessions().at(-1);
   if(!s)s=newSession(input);
   return result(storeSession(s));
  }
  case "kaiConcierge.save":{
   const s=getSession(input.id);if(!s)return fail("Conversation unavailable",procedure,"NOT_FOUND");
   if(input.expectedVersion!==s.version)return fail("Conversation changed in another request",procedure,"CONFLICT");
   for(const k of ["messages","input","title","body","signers","signingRequested","jurisdictionState"])if(Object.hasOwn(input,k))s[k]=input[k];
   s.version++;return result(storeSession(s));
  }
  case "kaiConcierge.turn":{
   const s=getSession(input.id);if(!s)return fail("Conversation unavailable",procedure,"NOT_FOUND");
   if(turnCache.has(input.turnId))return result(turnCache.get(input.turnId));
   if(failNextTurn){failNextTurn=false;s.input=input.prompt;s.lastError="Synthetic provider failure. Your saved conversation is safe. Try again.";s.status="error";s.version++;return fail(s.lastError,procedure);}
   if(input.expectedVersion!==s.version)return fail("Conversation changed in another request",procedure,"CONFLICT");
   s.messages.push({role:"user",content:input.prompt});s.input="";s.lastError=null;
   const already=s.creditUsed;
   let reply,kind,navigate;
   if(input.prompt===combinedSignerPrompt&&input.action==="discuss"){
    // An answer does not revise the canonical body. This fixture reproduces
    // the lost-update consequence of misclassifying a substantive signer turn.
    reply="I can use Avery Chen and Morgan Lee as the signers.";kind="answer";
   }
   else if(/clarify|ask me|what else/i.test(input.prompt)&&!s.completed){reply="Who should receive the confidential information?";kind="clarification";s.status="collecting";}
   else{
    s.title=s.title||"MyDojo NDA";
    s.body=s.body||"## Parties\nMyDojo and Example Supplier are evaluating a partnership.\n\n## Confidentiality\nKeep the supplied training manuals confidential for three years.\n\n## Acceptance\nSignatures will be requested after review.";
    if(already)s.body+="\n\n## Updated term\n"+input.prompt;
    if(input.prompt===combinedSignerPrompt){s.signers=structuredClone(combinedSigners);s.body+="\n\n## Printed signer names\nAvery Chen\nMorgan Lee";}
    s.completed=true;s.creditUsed=true;s.status="draft";if(!already)credits++;
    kind=already?"revision":"document";reply=already?"I updated this same document. Your original credit covers the revision.":"Your MyDojo draft is saved. I’ll stay with you while we prepare it.";
    saveDocument(s);navigate=`/studio?draft=${s.documentId}`;
   }
   s.messages.push({role:"assistant",content:reply});s.version++;
   const data={session:storeSession(s),reply,charged:!already&&s.creditUsed,kind,...(navigate?{navigate}:{})};turnCache.set(input.turnId,data);return result(data);
  }
  case "kaiConcierge.prepare":{
   const s=getSession(input.id);if(!s)return fail("Conversation unavailable",procedure,"NOT_FOUND");
   if(input.expectedVersion!==s.version)return fail("Conversation changed in another request",procedure,"CONFLICT");
   for(const k of ["title","body","signers"])if(Object.hasOwn(input,k))s[k]=input[k];
   if(input.prepare&&(!s.signers.length||s.signers.some(s=>!s.name||!s.email.includes("@"))))return result({session:publicSession(s),navigate:`/studio?draft=${s.documentId}`,missing:["Tell me each signer’s full name and exact email."]});
   s.status=input.prepare?"prepared":"draft";saveDocument(s);s.version++;
   return result({session:storeSession(s),navigate:input.prepare?`/send/${s.documentId}?kai=1`:`/studio?draft=${s.documentId}`});
  }
  case "studio.detail":{const d=documents.get(input.id);return result({title:d?.title||"Synthetic draft",body:d?.body||"",templateFill:null,editable:true,hasPdf:true,fieldCount:d?.signers.length?d.signers.length*2:0});}
  case "documents.detail":return result(documentDetail(input.id));
  case "documents.pageGeometry":return result([{width:612,height:792}]);
  case "documents.sealLayout":return result(null);
  case "studio.preview":case "documents.previewLayout":return result({base64:pdfBytes.toString("base64"),pageCount:1});
  case "kai.workflow":{const s=scopedSessions().find(s=>s.workflowId===input.workflowId);return result({completed:!!s?.completed,output:s?.body||null,mode:s?.mode||null});}
  default:unexpected.push(procedure);return fail(`Unexpected synthetic API: ${procedure}`,procedure);
 }
}

let vite;
if(process.env.FLOWDOCS_TEST_START_VITE==="1"){const {createServer}=await import("vite");vite=await createServer({server:{host:base.hostname,port:Number(base.port),strictPort:true,open:false,hmr:false}});await vite.listen();}
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:["--no-sandbox","--disable-dev-shm-usage"]});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
context.on("page",page=>page.on("pageerror",error=>errors.push(error.message)));
await context.addInitScript(()=>{
 Object.defineProperty(window,"MediaRecorder",{value:undefined,configurable:true});
 Object.defineProperty(window,"RTCPeerConnection",{value:undefined,configurable:true});
 window.__qaVoice={created:0,starts:0,aborts:0,stops:0,current:null};
 window.SpeechRecognition=class{
  constructor(){window.__qaVoice.created++;}
  start(){window.__qaVoice.starts++;window.__qaVoice.current=this;}
  stop(){window.__qaVoice.stops++;this.onend?.();}
  abort(){window.__qaVoice.aborts++;}
 };
});
await context.route("**/*",async route=>{
 const request=route.request(),url=new URL(request.url());
 if(["data:","blob:"].includes(url.protocol))return route.continue();
 if(url.origin!==base.origin)return route.abort();
 if(url.pathname.startsWith("/api/trpc/")){
  const procedures=decodeURIComponent(url.pathname.slice(10)).split(","),raw=request.method()==="GET"?url.searchParams.get("input"):request.postData(),input=raw?JSON.parse(raw):{},batch=url.searchParams.get("batch")==="1";
  const responses=procedures.map((procedure,i)=>{const wrapped=batch?input[String(i)]:input;return respond(procedure,wrapped&&Object.hasOwn(wrapped,"json")?superjson.deserialize(wrapped):wrapped,request.headers());});
  if(delayNextInputSave&&procedures.includes("kaiConcierge.save")){delayNextInputSave=false;inputSaveWaiting=true;await new Promise(resolve=>setTimeout(resolve,500));inputSaveWaiting=false;}
  if(delayNextPreparedDetail&&procedures.includes("documents.detail")){delayNextPreparedDetail=false;await new Promise(resolve=>setTimeout(resolve,500));}
  if(holdNextTurn&&procedures.includes("kaiConcierge.turn")){holdNextTurn=false;await new Promise(resolve=>{releaseHeldTurn=resolve;});}
  return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(batch?responses:responses[0])});
 }
 if(/^\/api\/documents\/\d+\/pdf$/.test(url.pathname))return route.fulfill({status:200,contentType:"application/pdf",body:pdfBytes});
 if(url.pathname.startsWith("/api/")){unexpected.push(url.pathname);return route.fulfill({status:500,body:"Unexpected synthetic API"});}
 return route.continue();
});
const page=await context.newPage();page.setDefaultTimeout(15000);
const count=procedure=>calls.filter(c=>c.procedure===procedure).length;
const concierge=()=>page.getByRole("complementary",{name:"Kai document concierge",exact:true});
async function showConcierge(){
 const launcher=page.getByRole("button",{name:"Open Kai concierge",exact:true});
 await launcher.or(concierge()).first().waitFor();
 if(await launcher.isVisible())try{await launcher.click({timeout:1000});}catch(error){if(!await concierge().isVisible())throw error;}
 await concierge().waitFor();
}
async function until(condition,message){const deadline=performance.now()+5000;while(!condition()){assert(performance.now()<deadline,message);await new Promise(resolve=>setTimeout(resolve,20));}}
async function check(name,task){const start=performance.now();await task();checks.push({name,status:"passed",elapsedMs:Math.round(performance.now()-start)});process.stdout.write(`PASS ${name}\n`);}
async function submit(text){await concierge().getByRole("textbox",{name:"Message Kai",exact:true}).fill(text);await concierge().getByRole("button",{name:"Send to Kai",exact:true}).click();}
async function noOverflow(label){await page.waitForFunction(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,undefined,{timeout:3000});const d=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert(d.scroll<=d.width+1,`${label}: ${JSON.stringify(d)}`);}
try{
 await check("Legacy notes and same workflow import when opening plain Studio",async()=>{
  await page.goto(new URL("/studio",base).href);
  await page.evaluate(({workflow})=>sessionStorage.setItem("flowdocs_kai_resume_v1:901:workspace",JSON.stringify({mode:"draft",messages:[{role:"user",content:"MyDojo and Example Supplier are evaluating a partnership. Keep the training manuals confidential for three years."},{role:"assistant",content:"I have those details. What would you like next?"}],input:"Prepare the MyDojo NDA from those notes.",workflowId:workflow,completed:false,jurisdictionSkipped:true,updatedAt:Date.now()})),{workflow:legacyWorkflow});
  sessions.clear();await page.reload();
  await showConcierge();
  await concierge().waitFor();
  await concierge().getByText("MyDojo and Example Supplier are evaluating a partnership. Keep the training manuals confidential for three years.",{exact:true}).waitFor();
  assert.equal(scopedSessions().at(-1).workflowId,legacyWorkflow);
  assert.equal(count("kaiConcierge.turn"),0);
 });
 await check("One request opens the populated Studio and keeps Kai present",async()=>{
  await concierge().getByRole("button",{name:"Send to Kai",exact:true}).click();
  await page.waitForURL(/\/studio\?draft=\d+/);
  await concierge().waitFor();
  assert.equal(credits,1);
  assert.equal(scopedSessions().length,1);
  assert.equal(scopedSessions()[0].workflowId,legacyWorkflow);
  await page.getByRole("textbox",{name:"Document text",exact:true}).waitFor();
  assert((await page.getByRole("textbox",{name:"Document text",exact:true}).inputValue()).includes("MyDojo and Example Supplier"));
 });
 await check("Field placement starts with Kai closed and preserves the conversation",async()=>{
  const conversation=await concierge().getByRole("log").innerText();
  await page.getByRole("button",{name:"Continue to design"}).first().click();
  const viewport=page.locator(".fd-prepare-viewport");
  await viewport.waitFor();
  await page.getByRole("button",{name:"Open Kai concierge"}).waitFor();
  assert(!await concierge().isVisible());
  for(const zoomed of [false,true]){
   if(zoomed) await page.getByRole("button",{name:"Zoom in",exact:true}).click();
   await viewport.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
   await viewport.hover();
   assert(await viewport.evaluate(el=>el.scrollHeight<=el.clientHeight+1),"PDF must not have an inner vertical scroll range");
   const top=await viewport.evaluate(el=>el.getBoundingClientRect().top);
   await page.mouse.wheel(0,-140);
   await page.waitForFunction(y=>document.querySelector(".fd-prepare-viewport").getBoundingClientRect().top>y+20,top);
  }
  await showConcierge();
  assert.equal(await concierge().getByRole("log").innerText(),conversation);
  await concierge().getByRole("button",{name:"Minimize Kai"}).click();
  await page.getByRole("button",{name:"Back to writing"}).click();
  await page.getByRole("textbox",{name:"Document text",exact:true}).waitFor();
  await showConcierge();
 });
 await check("Revision remains on the same document and credit",async()=>{
  const id=scopedSessions()[0].documentId;
  await submit("Change confidentiality duration to four years.");
  await concierge().getByText("I updated this same document. Your original credit covers the revision.",{exact:true}).waitFor();
  assert.equal(credits,1);assert.equal(scopedSessions()[0].documentId,id);
  assert(scopedSessions()[0].body.includes("four years"));
  await page.waitForFunction(()=>Array.from(document.querySelectorAll("textarea")).some(field=>field.value.includes("four years")));
  assert((await page.getByRole("textbox",{name:"Document text",exact:true}).inputValue()).includes("four years"),"Studio must display the current revision, not stale cached text.");
 });
 await check("A new Kai revision preserves unsaved manual edits until explicitly replaced",async()=>{
  const editor=page.getByRole("textbox",{name:"Document text",exact:true}),manual=(await editor.inputValue())+"\n\nManual note: keep this exact wording until I choose a saved version.";
  await editor.fill(manual);
  await submit("Add a plain-language definition of confidential information.");
  await page.getByRole("button",{name:"Load Kai’s saved version",exact:true}).waitFor();
  assert.equal(await editor.inputValue(),manual,"A background reply must not overwrite manual edits.");
  await page.getByRole("button",{name:"Load Kai’s saved version",exact:true}).click();
  assert.equal(await editor.inputValue(),scopedSessions()[0].body);
  assert.equal(credits,1);
 });
 await check("Send stays usable while the input autosave response is in flight",async()=>{
  const before=count("kaiConcierge.turn");delayNextInputSave=true;
  await concierge().getByRole("textbox",{name:"Message Kai",exact:true}).fill("Add a concise purpose heading.");
  await until(()=>inputSaveWaiting,"The delayed autosave should have started.");
  const button=concierge().getByRole("button",{name:"Send to Kai",exact:true});
  assert(await button.isEnabled(),"Background note saving must not disable the first Send click.");
  await button.click();
  await until(()=>count("kaiConcierge.turn")===before+1,"The clicked request should follow the serialized save.");
  await concierge().getByText("I updated this same document. Your original credit covers the revision.",{exact:true}).last().waitFor();
  assert.equal(credits,1);
 });
 await check("Input autosaves and reload restores the server conversation",async()=>{
  await concierge().getByRole("textbox",{name:"Message Kai",exact:true}).fill("Keep these additional notes for my next instruction.");
  await page.waitForFunction(()=>document.querySelector('[aria-label="Message Kai"]')?.value==="Keep these additional notes for my next instruction.");
  await page.waitForTimeout(1200);
  assert.equal(scopedSessions()[0].input,"Keep these additional notes for my next instruction.");
  await page.evaluate(()=>{sessionStorage.clear();localStorage.clear();});await page.reload();
  await showConcierge();
  await concierge().getByRole("textbox",{name:"Message Kai",exact:true}).waitFor();
  assert.equal(await concierge().getByRole("textbox",{name:"Message Kai",exact:true}).inputValue(),"Keep these additional notes for my next instruction.");
  assert.equal(scopedSessions().length,1);
 });
 await check("Failed turn retains the request and retry after reload reuses its turn ID",async()=>{
  failNextTurn=true;await submit("Revise the wording to use plain English.");
  await concierge().getByText(/Synthetic provider failure/).waitFor();
  const first=calls.filter(c=>c.procedure==="kaiConcierge.turn").at(-1).input;
  await page.reload();
  await showConcierge();
  await concierge().getByText(/Synthetic provider failure/).waitFor();
  assert.equal(await concierge().getByRole("textbox",{name:"Message Kai",exact:true}).inputValue(),first.prompt);
  await concierge().getByRole("button",{name:"Send to Kai",exact:true}).click();
  await concierge().getByText("I updated this same document. Your original credit covers the revision.",{exact:true}).last().waitFor();
  const next=calls.filter(c=>c.procedure==="kaiConcierge.turn").at(-1).input;
  assert.equal(next.turnId,first.turnId);assert.equal(credits,1);
 });
 await check("Kai refreshes cached review details and fills exact recipients without sending",async()=>{
  const id=scopedSessions()[0].documentId;
  // Visit the real review page while the draft has no recipients, so its query
  // cache holds the same stale empty data that caused the reported blank fields.
  await page.evaluate(id=>{history.pushState({},"",`/send/${id}`);dispatchEvent(new PopStateEvent("popstate"));},id);
  await page.getByRole("heading",{name:"Who needs to sign?",exact:true}).waitFor();
  await page.locator(".send-summary .summary-doc").getByText("MyDojo NDA",{exact:true}).waitFor();
  await page.getByPlaceholder("email@company.com",{exact:true}).waitFor();
  assert.equal(await page.getByPlaceholder("email@company.com",{exact:true}).inputValue(),"");
  await page.getByRole("button",{name:"Kai AI",exact:true}).click();
  await page.waitForURL(/\/kai$/);
  await concierge().getByRole("button",{name:"Prepare signatures",exact:true}).click();
  await concierge().getByRole("textbox",{name:"Message Kai",exact:true}).waitFor();
  await submit("Alex Example, alex@example.invalid");
  await page.waitForFunction(()=>document.querySelector('[aria-label="Kai document concierge"]')?.textContent?.includes("alex@example.invalid"));
  delayNextPreparedDetail=true;await submit("Prepare for signatures");
  await page.waitForURL(new RegExp(`/send/${id}\\?kai=1`));
  const recipientName=page.getByRole("textbox",{name:"Signer 1 · Alex Example name",exact:true}),recipientEmail=page.getByPlaceholder("email@company.com",{exact:true});
  await recipientName.waitFor();
  await page.waitForFunction(()=>document.querySelector('.recipient-form input')?.value==="Alex Example"&&document.querySelectorAll('.recipient-form input')[1]?.value==="alex@example.invalid");
  assert.equal(await recipientName.inputValue(),"Alex Example");
  assert.equal(await recipientEmail.inputValue(),"alex@example.invalid");
  assert(await recipientName.getAttribute("readonly")!==null,"Kai-prepared names must use the prepared review flow.");
  const reviewed=page.getByRole("checkbox",{name:"I reviewed the agreement, signature fields and exact recipient emails.",exact:true});
  await reviewed.waitFor();assert(!await reviewed.isChecked());
  assert(await page.getByRole("button",{name:"Send request",exact:true}).isDisabled(),"Sending remains gated on actual review.");
  assert.equal(new URL(page.url()).searchParams.get("kaiVersion"),String(scopedSessions()[0].version));
  assert.equal(scopedSessions()[0].documentId,id);assert.equal(documents.size,1);assert.equal(credits,1);
  assert.deepEqual(scopedSessions()[0].signers.map(s=>({name:s.name,email:s.email})),[{name:"Alex Example",email:"alex@example.invalid"}]);
  assert.equal(documentDetail(id).fields.length,2);assert.equal(count("documents.send"),0);
  await concierge().waitFor();
 });
 await check("Same-page preparation refreshes recipients while background updates preserve manual input",async()=>{
  const id=scopedSessions()[0].documentId,beforeURL=page.url(),turns=count("kaiConcierge.turn");
  const firstEmail=page.getByPlaceholder("email@company.com",{exact:true}).first();
  await firstEmail.fill("manual-review@example.invalid");
  const refreshed=page.waitForResponse(response=>new URL(response.url()).pathname.includes("documents.detail"));
  await page.evaluate(()=>{dispatchEvent(new Event("offline"));dispatchEvent(new Event("online"));});
  await (await refreshed).finished();await page.waitForTimeout(50);
  assert.equal(await firstEmail.inputValue(),"manual-review@example.invalid","Background detail refresh must preserve an intentional email edit.");
  await submit("Add another signer");
  await until(()=>scopedSessions()[0].signers.length===2,"Kai should collect a second signer in this same conversation.");
  await submit("Jordan Example, jordan@example.invalid");
  await until(()=>scopedSessions()[0].signers[1]?.email==="jordan@example.invalid","The second exact signer should be retained.");
  assert.equal(await firstEmail.inputValue(),"manual-review@example.invalid","Collecting the next signer must not silently replace review edits.");
  const reviewed=page.getByRole("checkbox",{name:"I reviewed the agreement, signature fields and exact recipient emails.",exact:true});
  await reviewed.check();
  await concierge().getByRole("button",{name:"Prepare signatures",exact:true}).click();
  await page.getByRole("textbox",{name:"Signer 2 · Jordan Example name",exact:true}).waitFor();
  assert.equal(new URL(page.url()).pathname,`/send/${id}`);assert.notEqual(page.url(),beforeURL,"Explicit preparation should carry a fresh initialization version.");
  assert.equal(await page.getByRole("textbox",{name:"Signer 1 · Alex Example name",exact:true}).inputValue(),"Alex Example");
  assert.equal(await page.getByRole("textbox",{name:"Signer 2 · Jordan Example name",exact:true}).inputValue(),"Jordan Example");
  assert.deepEqual(await page.getByPlaceholder("email@company.com",{exact:true}).evaluateAll(elements=>elements.map(element=>element.value)),["alex@example.invalid","jordan@example.invalid"]);
  assert(!await reviewed.isChecked(),"A changed prepared document requires a new review confirmation.");
  assert.equal(count("kaiConcierge.turn"),turns);assert.equal(credits,1);assert.equal(documents.size,1);assert.equal(count("documents.send"),0);
 });
 await check("Voice stays mounted and listening across workspace navigation",async()=>{
  await concierge().getByRole("button",{name:"Talk to Kai",exact:true}).click();
  await concierge().getByRole("button",{name:"Start conversation",exact:true}).click();
  await concierge().getByText("Listening… speak naturally.",{exact:true}).waitFor();
  const before=await page.evaluate(()=>({starts:window.__qaVoice.starts,aborts:window.__qaVoice.aborts}));
  await page.getByRole("button",{name:"Documents",exact:true}).click();
  await page.waitForURL(/\/documents$/);
  await concierge().getByText("Listening… speak naturally.",{exact:true}).waitFor();
  const after=await page.evaluate(()=>({starts:window.__qaVoice.starts,aborts:window.__qaVoice.aborts}));
  assert.deepEqual(after,before);
 });
 await check("Two signers in one spoken instruction revise the saved document and prepare exact recipients",async()=>{
  const id=scopedSessions()[0].documentId,workflow=scopedSessions()[0].workflowId,priorTurns=count("kaiConcierge.turn"),priorStarts=await page.evaluate(()=>window.__qaVoice.starts);
  await page.evaluate(text=>{const voice=window.__qaVoice.current;voice.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:text}}]});voice.stop();},combinedSignerPrompt);
  await until(()=>count("kaiConcierge.turn")>priorTurns,"The combined signer instruction should reach Kai.");
  const turn=calls.filter(c=>c.procedure==="kaiConcierge.turn").at(-1).input;
  assert.equal(turn.prompt,combinedSignerPrompt);assert.equal(turn.voice,true);
  assert.equal(turn.action,"revise","Substantive signer instructions must update the canonical document, not become a discussion-only answer.");
  await page.waitForURL(new RegExp(`/send/${id}\\?kai=1`));
  await page.getByRole("textbox",{name:"Signer 1 · Avery Chen name",exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.recipient-form input')?.value==="Avery Chen"&&document.querySelectorAll('.recipient-form input')[2]?.value==="Morgan Lee");
  assert.equal(await page.getByRole("textbox",{name:"Signer 1 · Avery Chen name",exact:true}).inputValue(),"Avery Chen");
  assert.equal(await page.getByRole("textbox",{name:"Signer 2 · Morgan Lee name",exact:true}).inputValue(),"Morgan Lee");
  assert.deepEqual(await page.getByPlaceholder("email@company.com",{exact:true}).evaluateAll(elements=>elements.map(element=>element.value)),combinedSigners.map(signer=>signer.email));
  assert(scopedSessions()[0].body.includes("## Printed signer names\nAvery Chen\nMorgan Lee"));
  assert.equal(documents.get(id).body,scopedSessions()[0].body);assert.deepEqual(documents.get(id).signers,combinedSigners);
  assert.equal(scopedSessions()[0].workflowId,workflow);assert.equal(scopedSessions()[0].documentId,id);assert.equal(credits,1);assert.equal(documents.size,1);assert.equal(count("documents.send"),0);
  await page.waitForFunction(previous=>window.__qaVoice.starts>previous,priorStarts);
  await concierge().getByText("Listening… speak naturally.",{exact:true}).waitFor();
 });
 await check("A dictated revision preserves the same workflow and resumes listening in Studio",async()=>{
  const id=scopedSessions()[0].documentId,prior=await page.evaluate(()=>window.__qaVoice.starts);
  await page.evaluate(()=>{const voice=window.__qaVoice.current;voice.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:"Change the term to five years."}}]});voice.stop();});
  await page.waitForURL(new RegExp(`/studio\\?draft=${id}`));
  await page.waitForFunction(previous=>window.__qaVoice.starts>previous,prior);
  await concierge().getByText("Listening… speak naturally.",{exact:true}).waitFor();
  const turn=calls.filter(c=>c.procedure==="kaiConcierge.turn").at(-1).input;
  assert.equal(turn.voice,true);assert.equal(turn.action,"revise");assert.equal(turn.id,scopedSessions()[0].id);
  assert.equal(credits,1);assert.equal(scopedSessions()[0].documentId,id);
 });
 await check("A failed voice turn keeps its words and spoken retry reuses the same request",async()=>{
  const prior=await page.evaluate(()=>window.__qaVoice.starts);failNextTurn=true;
  await page.evaluate(()=>{const voice=window.__qaVoice.current;voice.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:"Change the purpose to evaluation."}}]});voice.stop();});
  await concierge().getByText(/Synthetic provider failure/).waitFor();
  assert.equal(await concierge().getByRole("textbox",{name:"Message Kai",exact:true}).inputValue(),"Change the purpose to evaluation.");
  const failed=calls.filter(c=>c.procedure==="kaiConcierge.turn").at(-1).input,priorTurns=count("kaiConcierge.turn");
  await page.waitForFunction(previous=>window.__qaVoice.starts>previous,prior);
  const beforeRetry=await page.evaluate(()=>window.__qaVoice.starts);
  await page.evaluate(()=>{const voice=window.__qaVoice.current;voice.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:"retry"}}]});voice.stop();});
  await until(()=>count("kaiConcierge.turn")>priorTurns,"The spoken retry should invoke the saved request.");
  const retried=calls.filter(c=>c.procedure==="kaiConcierge.turn").at(-1).input;
  assert.equal(retried.prompt,failed.prompt,"Spoken retry must keep the exact original words.");
  assert.equal(retried.turnId,failed.turnId,"Spoken retry must not create a different provider request.");
  assert.equal(retried.voice,true);assert.equal(credits,1);
  await page.waitForFunction(previous=>window.__qaVoice.starts>previous,beforeRetry);
  await concierge().getByText("Listening… speak naturally.",{exact:true}).waitFor();
  await concierge().getByRole("button",{name:"End conversation",exact:true}).click();
  await concierge().getByText("Microphone is off.",{exact:true}).waitFor();
 });
 await check("Desktop and mobile concierge fit the viewport",async()=>{
  await noOverflow("Desktop concierge");await page.screenshot({path:path.join(output,"concierge-desktop.png"),fullPage:true,animations:"disabled"});
  await page.setViewportSize({width:390,height:844});await noOverflow("Mobile concierge");await page.screenshot({path:path.join(output,"concierge-mobile.png"),fullPage:true,animations:"disabled"});
  await page.setViewportSize({width:1440,height:1000});
 });
 await check("An explicit new-document voice command creates a separate workflow without restarting Kai",async()=>{
  const original=structuredClone(scopedSessions()[0]);
  await concierge().getByRole("textbox",{name:"Message Kai",exact:true}).fill("");
  await concierge().getByRole("button",{name:"Start conversation",exact:true}).click();
  await concierge().getByText("Listening… speak naturally.",{exact:true}).waitFor();
  const prior=await page.evaluate(()=>{window.__qaVoicePanel=document.querySelector('.fd-kai-voice');return window.__qaVoice.starts;});
  await page.evaluate(()=>{const voice=window.__qaVoice.current;voice.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:"Create a new document for Northwind and Vendor Two."}}]});voice.stop();});
  await until(()=>scopedSessions().length===2&&scopedSessions().at(-1).completed,"A second completed workflow should be created.");
  const next=scopedSessions().at(-1);
  await page.waitForURL(new RegExp(`/studio\\?draft=${next.documentId}`));
  await page.waitForFunction(previous=>window.__qaVoice.starts>previous,prior);
  await concierge().getByText("Listening… speak naturally.",{exact:true}).waitFor();
  assert(await page.evaluate(()=>document.contains(window.__qaVoicePanel)),"The active voice panel must remain mounted.");
  assert.notEqual(next.workflowId,original.workflowId);assert.notEqual(next.documentId,original.documentId);
  assert.equal(scopedSessions()[0].body,original.body);assert.equal(scopedSessions()[0].documentId,original.documentId);
  assert.equal(documents.size,2);assert.equal(credits,2,"The second document uses one new credit; the first remains covered.");
  assert.equal(count("documents.send"),0);
  await concierge().getByRole("button",{name:"End conversation",exact:true}).click();
  await concierge().getByText("Microphone is off.",{exact:true}).waitFor();
 });
 await check("A delayed response cannot restore the previous workspace's conversation",async()=>{
  holdNextTurn=true;
  await submit("Change the final heading to confidentiality obligations.");
  await until(()=>typeof releaseHeldTurn==="function","A previous-workspace response should be held.");
  ownerId=902;await page.goto(new URL("/kai",base).href);
  await concierge().waitFor();
  await concierge().getByText("Tell me what’s happening.",{exact:true}).waitFor();
  releaseHeldTurn();releaseHeldTurn=undefined;
  await page.waitForTimeout(250);
  assert.equal(scopedSessions().length,1);
  assert.equal(scopedSessions()[0].messages.length,0);
  assert(!scopedSessions()[0].body.includes("MyDojo"));
  assert.equal(scopedSessions()[0]._scope,"901:902");
  assert(!await concierge().getByRole("log",{name:"Conversation with Kai"}).innerText());
  assert(new URL(page.url()).pathname==="/kai");
 });
 await check("A Studio-only failed legacy job is recovered under its exact workspace scope",async()=>{
  const workflow="22222222-2222-4222-8222-222222222222";
  await page.evaluate(({workflow})=>sessionStorage.setItem("flowdocs_studio_kai_v1:901-workspace-903:new",JSON.stringify({id:workflow,prompt:"MyDojo NDA from the supplier meeting notes.",intent:"generate",messages:[{role:"user",content:"Keep the supplier meeting notes confidential for two years."}],result:null,started:Date.now()})),{workflow});
  ownerId=903;await page.goto(new URL("/kai",base).href);
  await concierge().getByText("Keep the supplier meeting notes confidential for two years.",{exact:true}).waitFor();
  assert.equal(scopedSessions().length,1);assert.equal(scopedSessions()[0].workflowId,workflow);
  assert.equal(scopedSessions()[0].input,"MyDojo NDA from the supplier meeting notes.");
  assert.equal(scopedSessions()[0]._scope,"901:903");
  const imported=calls.length;await page.reload();
  await concierge().getByText("Keep the supplier meeting notes confidential for two years.",{exact:true}).waitFor();
  assert.equal(scopedSessions().length,1,"Reload must not clone an already recovered legacy conversation.");
  assert.equal(calls.slice(imported).filter(c=>c.procedure==="kaiConcierge.open"&&c.input?.legacy).length,0);
 });
 assert.equal(count("documents.send"),0,"Concierge must never send a request during these actions.");
 assert.deepEqual(unexpected,[],"Unexpected API calls");assert.deepEqual(errors,[],"Browser errors");
 await writeFile(path.join(output,"report.json"),JSON.stringify({checks,calls,unexpected,errors,credits,scope:"Local synthetic browser verification; not real provider or microphone performance."},null,2));
 process.stdout.write(JSON.stringify({passed:checks.length,credits,unexpected,errors,output})+"\n");
}catch(error){await page.screenshot({path:path.join(output,"failure.png"),fullPage:true}).catch(()=>{});await writeFile(path.join(output,"failure.json"),JSON.stringify({error:String(error),checks,calls,unexpected,errors},null,2));throw error;}finally{await browser.close();await vite?.close();}
