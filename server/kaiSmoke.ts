// A manually enabled diagnostic. Never logs credentials, request headers or raw errors.
export async function runKaiSmokeTest() {
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.KAI_MODEL;
  const started = Date.now();
  if (!key || !model) { console.log("KAI_SMOKE missing configuration"); return; }
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        model,
        max_completion_tokens: 3500,
        messages: [
          { role: "system", content: "You are Kai, FlowDocs' document assistant. Reply with exactly: Kai is connected." },
          { role: "user", content: "Connection test using fictional sample data only." },
        ],
      }),
    });
    const data = await response.json().catch(() => ({}));
    const reply = data.choices?.[0]?.message?.content;
    const elapsedMs = Date.now() - started;
    if (response.ok && typeof reply === "string" && reply.trim()) {
      console.log("KAI_SMOKE success " + JSON.stringify({ status: response.status, model: data.model, reply: reply.slice(0, 150), expectedReply: reply.trim() === "Kai is connected.", elapsedMs }));
    } else {
      console.log("KAI_SMOKE failure " + JSON.stringify({ status: response.status, code: data.error?.code ?? "no_text", type: data.error?.type ?? "unknown", elapsedMs }));
    }
  } catch (error) {
    console.log("KAI_SMOKE failure " + JSON.stringify({ type: error instanceof Error ? error.name : "unknown", elapsedMs: Date.now() - started }));
  }
}

// Optional, synthetic production check. Does not touch customer records or credits.
export async function runKaiDraftSmokeTest(){
 const key=process.env.OPENAI_API_KEY,model=process.env.KAI_MODEL;
 if(!key||!model){console.log("KAI_DRAFT_SMOKE missing configuration");return}
 try{
  const {requestKaiCompletion}=await import("./kaiProvider");
  const facts=["Draft a fictional membership agreement.","The parties are Example Training and Example Student.","The service is martial arts training.","The student is an adult.","$149 monthly for 12 months.","Recurring payment due on the tenth."];
  const result=await requestKaiCompletion({model,store:false,max_completion_tokens:12000,response_format:{type:"json_schema",json_schema:{name:"kai_result",strict:true,schema:{type:"object",properties:{kind:{type:"string",enum:["document","clarification"]},reply:{type:"string"}},required:["kind","reply"],additionalProperties:false}}},messages:[{role:"system",content:"You are Kai, FlowDocs' document assistant. Produce one complete editable agreement draft (kind document). Return exactly a JSON object with keys kind and reply. Preserve the facts, include numbered clauses and signature lines, use placeholders for unknown terms. Do not send, sign, or claim legal validity. This is a fictional QA draft only."},...facts.flatMap(content=>[{role:"user",content},{role:"assistant",content:"Got it."}]),{role:"user",content:"First payment today (December 11, 2026). Make the agreement ready for signature."}]},key,"generate","draft");
  const checks={document:result.kind==="document",names:/Example Training/i.test(result.reply)&&/Example Student/i.test(result.reply),price:/149/.test(result.reply),term:/(?:12|twelve)[\s-]*months?\b|(?:one|1)[\s-]*year\b/i.test(result.reply),signature:/signatur/i.test(result.reply)};
  console.log("KAI_DRAFT_SMOKE "+(Object.values(checks).every(Boolean)?"success ":"incomplete ")+JSON.stringify(checks));
  // This is synthetic output only; log a bounded excerpt about the duration if the check fails.
  if(!checks.term)console.log("KAI_DRAFT_SMOKE synthetic duration excerpt "+JSON.stringify(result.reply.split(/\n/).filter(line=>/\b(?:term|duration|month|year)\b/i.test(line)).slice(0,4).map(line=>line.slice(0,240))));
 }catch(e){console.log("KAI_DRAFT_SMOKE failure "+(e instanceof Error?e.name:"UnknownError"))}
}

// Explicitly enabled QA: fictional examples only, no customer data, sends or credits.
export async function runKaiKnowledgeSmokeTest(){
 const key=process.env.OPENAI_API_KEY,model=process.env.KAI_MODEL;
 if(!key||!model){console.log("KAI_KNOWLEDGE_SMOKE missing configuration");return}
 const {requestKaiCompletion}=await import("./kaiProvider");
 const {agreementKnowledgeContext}=await import("../shared/kaiAgreementKnowledge");
 const cases=[
  {id:"nda",prompt:"Draft a fictional one-way non-disclosure agreement. Example Discloser shares confidential staffing plans with Example Recipient for evaluation only, confidentiality for two years. Use placeholders for unknown details.",checks:[/Example Discloser/i,/Example Recipient/i,/confidential/i]},
  {id:"commercial",prompt:"Draft a fictional commercial lease agreement. Example Landlord leases Suite 4 to Example Tenant for an office, $1,500 monthly for 12 months. Use labeled placeholders for unconfirmed terms; review only.",checks:[/Example Landlord/i,/Example Tenant/i,/1,?500/,/lease/i]},
  {id:"softwaredev",prompt:"Draft a fictional website development agreement. Example Web builds a five-page site for Example Client for $900, delivery in 30 days. Use labeled placeholders for unknown details; review only.",checks:[/Example Web/i,/Example Client/i,/900/,/website|site/i]},
 ];
 await Promise.all(cases.map(async c=>{
  try{
   const result=await requestKaiCompletion({model,store:false,max_completion_tokens:7000,response_format:{type:"json_schema",json_schema:{name:"kai_result",strict:true,schema:{type:"object",properties:{kind:{type:"string",enum:["document","clarification"]},reply:{type:"string"}},required:["kind","reply"],additionalProperties:false}}},messages:[{role:"system",content:"You are Kai, FlowDocs' document assistant. Produce a substantive fictional editable agreement draft (kind document) with confirmed facts, numbered clauses and signature lines. Return exactly a JSON object with keys kind and reply. Use placeholders for unknown terms; never claim legal validity or send. "+agreementKnowledgeContext([c.prompt])},{role:"user",content:c.prompt}]},key,"generate","draft");
   const passed=result.kind==="document"&&c.checks.every(r=>r.test(result.reply));
   console.log("KAI_KNOWLEDGE_SMOKE "+c.id+" "+(passed?"success":"incomplete")+" "+JSON.stringify({kind:result.kind,confirmedFacts:c.checks.map(r=>r.test(result.reply))}));
  }catch(e){console.log("KAI_KNOWLEDGE_SMOKE "+c.id+" failure "+(e instanceof Error?e.name:"UnknownError"))}
 }));
}

// Optional live public-source diagnostic. No user records, prompts or document credits.
export async function runKaiStateResearchSmokeTest(){
 const {currentAgreementResearch}=await import("./jurisdictionResearch");
 const {agreementResearchRequest}=await import("../shared/jurisdictionReview");
 const cases=[{state:"TX" as const,type:"Martial arts membership agreement"},{state:"CA" as const,type:"Residential lease"}];
 await Promise.all(cases.map(async c=>{
  try{
   const result=await currentAgreementResearch(agreementResearchRequest(c.state,[c.type]));
   console.log("KAI_STATE_SMOKE "+c.state+" "+(result.sources.length&&result.summary.length>=30?"success":"incomplete")+" "+JSON.stringify({profile:result.agreementProfileId,sourceCount:result.sources.length,sourceHosts:result.sources.map(s=>new URL(s.url).hostname)}));
  }catch(e){console.log("KAI_STATE_SMOKE "+c.state+" failure "+(e instanceof Error?e.name:"UnknownError"))}
 }));
}
