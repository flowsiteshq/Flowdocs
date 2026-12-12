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
