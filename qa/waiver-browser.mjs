/**
 * FlowDocs waiver browser regressions. Localhost and synthetic APIs only.
 * FLOWDOCS_TEST_START_VITE=1 FLOWDOCS_TEST_BASE_URL=http://127.0.0.1:3102 \
 *   CHROMIUM_EXECUTABLE=/tmp/chromium node qa/waiver-browser.mjs
 * No customer record, legal signature, publication, email, or model call occurs.
 */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import path from "node:path";
import {createRequire} from "node:module";
import {performance} from "node:perf_hooks";
import superjson from "superjson";
import { emptyConciergeSession } from "./fixtures/concierge-empty.mjs";
const require=createRequire(import.meta.url);
let chromium;
try{({chromium}=require("playwright"));}catch{
 const modules=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
 if(!modules)throw Error("Playwright or CODEX_PRIMARY_RUNTIME_NODE_MODULES is required.");
 ({chromium}=createRequire(path.join(modules,"package.json"))("playwright"));
}
const base=new URL(process.env.FLOWDOCS_TEST_BASE_URL||"http://127.0.0.1:3102");
assert(["127.0.0.1","localhost","[::1]"].includes(base.hostname),"Synthetic harness must only run against localhost.");
const output=process.env.FLOWDOCS_TEST_OUTPUT||"/tmp/flowdocs-waiver-browser";
await mkdir(output,{recursive:true});
const adultToken="a".repeat(48),childToken="b".repeat(48);
const time=new Date("2026-12-13T12:00:00Z");
const user={id:711,openId:"synthetic-qa",name:"QA Owner",email:"qa@example.invalid",loginMethod:"test",role:"user",workspaceScopeId:711,createdAt:time,updatedAt:time,lastSignedIn:time};
const body="SYNTHETIC QA ONLY. This fictional test text creates no agreement or legal waiver. Please follow venue instructions during this non-existent demonstration activity.";
const forms=[
 {id:201,ownerId:711,title:"QA Adult Participation",organization:"QA Activity Studio",body,active:true,publicToken:adultToken,revision:1,validityDays:365,retentionDays:365,signerPolicy:"self",businessLogo:null,updatedAt:time},
 {id:202,ownerId:711,title:"QA Child Participation",organization:"QA Activity Studio",body,active:true,publicToken:childToken,revision:1,validityDays:365,retentionDays:365,signerPolicy:"guardian",businessLogo:null,updatedAt:time},
];
const portal={slug:"qa-activity-studio",businessName:"QA Activity Studio",welcomeTitle:"Choose your participation form",welcomeMessage:"Synthetic QA portal. No legal agreement is created.",color:"#17365b",logo:null,banner:null,autoInclude:true,published:true,cards:[{formId:201,visible:true,description:"Adult participants",image:null},{formId:202,visible:true,description:"Parents complete this for children",image:null}]};
const generated={kind:"document",title:"QA Generated Child Waiver",reason:"Fictional supplied terms",reply:body+"\n\nGuardian reviews the fictional activity instructions. This is test text only.",signers:[{role:"Parent or guardian",fields:["signature","date"]}]};
const calls=[],unexpected=[],errors=[],checks=[];
const result=data=>({result:{data:superjson.serialize(data)}});
const fail=(message,procedure)=>({error:superjson.serialize({message,code:-32603,data:{code:"INTERNAL_SERVER_ERROR",httpStatus:500,path:procedure}})});
function respond(procedure,input){
 calls.push({procedure,input});
 switch(procedure){
  case "auth.me":return result(user);
  case "team.current":return result({ownerId:711,role:"owner",ownerName:"QA Owner",canManageTeam:true,canManageSettings:true});
  case "team.workspaces":return result({selectedOwnerId:711,choices:[{ownerId:711,name:"QA workspace",role:"owner"}]});
  case "workspace.preferences":return result({workspaceName:"QA workspace",organizationName:"QA Activity Studio",senderName:"QA Owner",replyToEmail:"qa@example.invalid",onboardingDismissed:true});
  case "subscriptions.status":return result({active:true,planId:"business",usage:{sent:0,limit:150}});
  case "subscriptions.ownerTest":return result(false);
  case "notifications.list":case "documents.list":case "contacts.list":case "templates.list":return result([]);
  case "brandKit.get":return result({companyName:"QA Activity Studio",monogram:"QA",color:"navy",style:"round",establishedYear:"",curvedText:false,border:"double",sealCenter:"monogram",showLogo:false,showSeal:false,logo:null});
  case "kai.available":return result({configured:true,limit:250,used:0,tier:"business"});
  case "kaiConcierge.recent":return result([]);
  case "kaiConcierge.open":return result(emptyConciergeSession(user.id,input));
  case "kai.chat":return result({reply:generated.reply,kind:"document",completed:true,charged:true,workflowId:input.workflowId,studioResult:generated,stateReview:null,stateReviewUnavailable:false,fillResult:null});
  case "kai.workflow":return result({completed:false,output:null,mode:"draft"});
  case "waivers.forms":return result(forms);
  case "waivers.stats":return result({total:0,valid:0,expired:0});
  case "waivers.form":return result(forms.find(f=>f.id===input.id));
  case "waivers.save":{
   const existing=forms.find(f=>f.id===input.id);const id=existing?.id??301;const revision=existing?existing.revision+1:1;
   const saved={...input,id,ownerId:711,revision,active:false,publicToken:"c".repeat(48),businessLogo:null,updatedAt:time};
   if(existing)Object.assign(existing,saved);else forms.push(saved);
   return result({id,revision});
  }
  case "waivers.lookup":return result({records:[],total:0});
  case "waiverPortal.get":return result({config:portal,revision:1});
  case "waiverPortal.publicPage":return result({...portal,cards:forms.filter(f=>f.active).map(f=>({title:f.title,token:f.publicToken,signerPolicy:f.signerPolicy,validityDays:f.validityDays,description:portal.cards.find(c=>c.formId===f.id)?.description??"",image:null}))});
  case "waivers.publicForm":return result(forms.find(f=>f.active&&f.publicToken===input.token));
  case "waivers.sign":return result({id:991,receipt:"synthetic-receipt-only"});
  default:unexpected.push(procedure);return fail("Unexpected synthetic API operation: "+procedure,procedure);
 }
}
let vite;
if(process.env.FLOWDOCS_TEST_START_VITE==="1"){
 const {createServer}=await import("vite");vite=await createServer({server:{host:base.hostname,port:Number(base.port),strictPort:true,open:false}});await vite.listen();
}
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:["--no-sandbox","--disable-dev-shm-usage"]});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
context.on("page",page=>page.on("pageerror",error=>errors.push(error.message)));
await context.route("**/*",async route=>{
 const request=route.request(),url=new URL(request.url());
 if(url.protocol==="data:"||url.protocol==="blob:")return route.continue();
 if(url.origin!==base.origin)return route.abort();
 if(url.pathname.startsWith("/api/trpc/")){
  const procedures=decodeURIComponent(url.pathname.slice("/api/trpc/".length)).split(","),raw=request.method()==="GET"?url.searchParams.get("input"):request.postData(),input=raw?JSON.parse(raw):{},batch=url.searchParams.get("batch")==="1";
  const responses=procedures.map((procedure,i)=>{const wrapped=batch?input[String(i)]:input;return respond(procedure,wrapped&&Object.hasOwn(wrapped,"json")?superjson.deserialize(wrapped):wrapped);});
  return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(batch?responses:responses[0])});
 }
 if(url.pathname.startsWith("/api/")){unexpected.push(url.pathname);return route.fulfill({status:500,body:"Unexpected API request"});}
 return route.continue();
});
const page=await context.newPage();page.setDefaultTimeout(15000);
async function check(name,task){const start=performance.now();await task();checks.push({name,status:"passed",elapsedMs:Math.round(performance.now()-start)});process.stdout.write(`PASS ${name}\n`);}
const signCount=()=>calls.filter(c=>c.procedure==="waivers.sign").length;
async function noOverflow(label){await page.waitForFunction(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,undefined,{timeout:3000});const d=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert(d.scroll<=d.width+1,label+" overflows "+JSON.stringify(d));}
try{
 await check("Waiver Suite offers an obvious Create with Kai entry",async()=>{
  await page.goto(new URL("/waivers",base).href);
  await page.getByRole("heading",{name:"Waivers, ready for check-in."}).waitFor();
  assert.equal(await page.getByRole("link",{name:"Create with Kai",exact:true}).getAttribute("href"),"/studio?mode=waiver&assistant=kai");
 });
 await check("Kai entry stays in waiver mode and opens its composer",async()=>{
  await page.getByRole("link",{name:"Create with Kai",exact:true}).click();
  await page.getByRole("heading",{name:"Create a waiver form"}).waitFor();
  await page.getByRole("textbox",{name:"What should your waiver cover?"}).waitFor();
  assert.equal(await page.getByRole("button",{name:"Waiver mode",exact:true}).getAttribute("aria-pressed"),"true");
  assert(await page.getByRole("button",{name:"Publish waiver",exact:true}).isDisabled());
 });
 await check("Synthetic Kai output applies to the waiver editor without creating a signing document",async()=>{
  await page.getByRole("textbox",{name:"What should your waiver cover?"}).fill("Create fictional QA participation text for a guardian and child. No legal waiver. Do not add financial terms.");
  await page.getByRole("button",{name:"Create with Kai",exact:true}).click();
  await page.getByRole("button",{name:"Use waiver draft",exact:true}).waitFor();
  await page.getByRole("button",{name:"Use waiver draft",exact:true}).click();
  assert.equal(await page.getByRole("textbox",{name:"Waiver text",exact:true}).inputValue(),generated.reply);
  assert.equal(await page.getByRole("textbox",{name:"Form title",exact:true}).inputValue(),generated.title);
  assert.equal(calls.filter(c=>c.procedure.startsWith("documents.")||c.procedure==="studio.save").length,0);
  const request=calls.find(c=>c.procedure==="kai.chat").input;assert.equal(request.studioIntent,"custom");assert(request.messages[0].content.includes("reusable participation waiver"));
 });
 await check("Publication requires review, and editing invalidates that review",async()=>{
  const reviewed=page.getByRole("checkbox",{name:/I have reviewed this waiver text/});
  assert(await page.getByRole("button",{name:"Publish waiver",exact:true}).isDisabled());
  await reviewed.check();assert(await page.getByRole("button",{name:"Publish waiver",exact:true}).isEnabled());
  await page.getByRole("combobox",{name:"Who can sign this waiver?"}).selectOption("guardian");
  assert(!(await reviewed.isChecked()));assert(await page.getByRole("button",{name:"Publish waiver",exact:true}).isDisabled());
  assert.equal(calls.filter(c=>c.procedure==="waivers.publish").length,0);
 });
 await check("Save creates a private guardian waiver draft with the generated content",async()=>{
  await page.getByRole("button",{name:"Save draft",exact:true}).click();await page.waitForURL(/\/waivers$/);
  await page.getByRole("heading",{name:generated.title}).waitFor();
  const saved=calls.filter(c=>c.procedure==="waivers.save").at(-1).input;
  assert.equal(saved.signerPolicy,"guardian");assert.equal(saved.body,generated.reply);assert.equal(saved.organization,"QA Activity Studio");
  assert.equal(forms.find(f=>f.id===301).active,false);assert.equal(calls.filter(c=>c.procedure==="waivers.publish").length,0);
 });
 await check("Portal designer previews separate adult and guardian cards while excluding the private draft",async()=>{
  await page.getByRole("button",{name:"Portal Designer",exact:true}).click();
  await page.getByRole("heading",{name:"Waiver Portal Designer"}).waitFor();
  const preview=page.getByRole("region",{name:"Available waivers"});
  assert.equal(await preview.locator(".wvp-card").count(),2);
  assert((await preview.innerText()).includes("Adult participant"));assert((await preview.innerText()).includes("Parent or legal guardian"));
  assert(!(await preview.innerText()).includes(generated.title));
  await noOverflow("Desktop portal preview");
 });
 await check("Public portal routes adult and guardian cards into the correct kiosk forms",async()=>{
  await page.goto(new URL("/w/qa-activity-studio?kiosk=1",base).href);
  await page.getByRole("heading",{name:portal.welcomeTitle}).waitFor();
  const adult=page.getByRole("link",{name:/QA Adult Participation/}),child=page.getByRole("link",{name:/QA Child Participation/});
  assert((await adult.getAttribute("href")).includes(adultToken+"?portal=qa-activity-studio&kiosk=1"));
  assert((await child.getAttribute("href")).includes(childToken+"?portal=qa-activity-studio&kiosk=1"));
  await adult.click();await page.getByRole("heading",{name:"QA Adult Participation"}).waitFor();
  assert.equal(await page.getByRole("combobox",{name:"I am signing"}).inputValue(),"self");assert(await page.getByRole("combobox",{name:"I am signing"}).isDisabled());
  assert.equal(await page.getByRole("textbox",{name:"Parent or legal guardian full name"}).count(),0);
 });
 await check("Kiosk blocks mismatched names and clears all guest data on explicit reset",async()=>{
  await page.getByRole("textbox",{name:"Participant full name"}).fill("QA Adult Guest");
  await page.getByRole("textbox",{name:"Contact email"}).fill("qa-adult@example.invalid");
  await page.getByRole("textbox",{name:"Type signer full name as your electronic signature"}).fill("Different QA Name");
  await page.getByRole("checkbox").check();
  assert(await page.getByRole("button",{name:"Agree and sign waiver"}).isDisabled());assert.equal(signCount(),0);
  assert.equal(await page.getByRole("textbox",{name:"Contact email"}).getAttribute("autocomplete"),"off");
  page.once("dialog",dialog=>dialog.accept());await page.getByRole("button",{name:"Clear form",exact:true}).click();
  for(const name of ["Participant full name","Contact email","Type signer full name as your electronic signature"])assert.equal(await page.getByRole("textbox",{name}).inputValue(),"");
  assert(!(await page.getByRole("checkbox").isChecked()));assert.equal(signCount(),0);
 });
 await check("Guardian kiosk keeps child and signer identities separate and enforces required email",async()=>{
  await page.getByRole("link",{name:"Back to all waivers"}).click();await page.getByRole("link",{name:/QA Child Participation/}).click();
  await page.getByRole("heading",{name:"QA Child Participation"}).waitFor();
  assert.equal(await page.getByRole("combobox",{name:"I am signing"}).inputValue(),"guardian");assert(await page.getByRole("combobox",{name:"I am signing"}).isDisabled());
  await page.getByRole("textbox",{name:"Participant full name"}).fill("QA Child Guest");
  await page.getByRole("textbox",{name:"Parent or legal guardian full name"}).fill("QA Parent Guest");
  await page.getByRole("textbox",{name:"Type signer full name as your electronic signature"}).fill("QA Parent Guest");
  await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"Agree and sign waiver"}).click();assert.equal(signCount(),0,"Missing required email must block submission in browser");
  await page.getByRole("textbox",{name:"Contact email"}).fill("qa-parent@example.invalid");
  await page.setViewportSize({width:390,height:844});await noOverflow("Mobile guardian kiosk");
  await page.screenshot({path:path.join(output,"waiver-kiosk-mobile.png"),fullPage:true,animations:"disabled"});
 });
 await check("Synthetic completion removes guest data and Next guest returns to the portal",async()=>{
  await page.getByRole("button",{name:"Agree and sign waiver"}).click();
  await page.getByRole("heading",{name:"Waiver signed!"}).waitFor();
  assert.equal(signCount(),1);
  const sent=calls.find(c=>c.procedure==="waivers.sign").input;
  assert.equal(sent.participant,"QA Child Guest");assert.equal(sent.signer,"QA Parent Guest");assert.equal(sent.signerType,"guardian");
  const displayed=await page.locator("body").innerText();assert(!displayed.includes("QA Child Guest"));assert(!displayed.includes("qa-parent@example.invalid"));
  await page.getByRole("button",{name:"Next guest",exact:true}).click();
  await page.waitForURL(/\/w\/qa-activity-studio\?kiosk=1$/);
  await page.getByRole("link",{name:/QA Child Participation/}).click();
  await page.getByRole("textbox",{name:"Parent or legal guardian full name"}).waitFor();
  for(const name of ["Participant full name","Parent or legal guardian full name","Contact email","Type signer full name as your electronic signature"])assert.equal(await page.getByRole("textbox",{name}).inputValue(),"");
  assert(!(await page.getByRole("checkbox").isChecked()));
 });
 await check("An abandoned kiosk form resets after inactivity without saving a signature",async()=>{
  await page.clock.install();
  await page.getByRole("textbox",{name:"Participant full name"}).fill("QA Abandoned Guest");
  await page.clock.fastForward(120100);
  await page.waitForURL(/\/w\/qa-activity-studio\?kiosk=1$/);
  await page.getByRole("link",{name:/QA Child Participation/}).click();
  await page.getByRole("textbox",{name:"Participant full name"}).waitFor();
  assert.equal(await page.getByRole("textbox",{name:"Participant full name"}).inputValue(),"");assert.equal(signCount(),1);
  const storage=await page.evaluate(()=>({session:{...sessionStorage},local:{...localStorage}}));
  assert(!JSON.stringify(storage).includes("QA Abandoned Guest"));assert(!JSON.stringify(storage).includes("qa-parent@example.invalid"));
  await noOverflow("Reset mobile kiosk");
 });
 assert.deepEqual(unexpected,[],"Unhandled fixture API calls");assert.deepEqual(errors,[],"Browser exceptions");
 const report={kind:"local-waiver-browser-regression",apiMode:"All synthetic. No real signatures, publication, emails, customer data or model calls.",checks,unexpectedApi:unexpected,pageErrors:errors,syntheticSignSubmissions:signCount(),realSignatureSubmissions:0,realPublications:0,screenshots:["waiver-kiosk-mobile.png"]};
 await writeFile(path.join(output,"report.json"),JSON.stringify(report,null,2));process.stdout.write(JSON.stringify(report,null,2)+"\n");
}catch(error){
 await page.screenshot({path:path.join(output,"failure.png"),fullPage:true}).catch(()=>{});
 await writeFile(path.join(output,"failure.json"),JSON.stringify({error:String(error),checks,unexpected,errors,recentCalls:calls.slice(-15)},null,2));throw error;
}finally{await context.close();await browser.close();await vite?.close();}
