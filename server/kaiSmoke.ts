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
