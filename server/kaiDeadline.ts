/** Keep provider work within the interactive drafting budget and leave time to save. */
export const KAI_REQUEST_BUDGET_MS = 25_000;
export const KAI_PROVIDER_BUDGET_MS = 22_000;
export const KAI_RESEARCH_BUDGET_MS = 8_000;

export class KaiProviderError extends Error {
  constructor(public stage: string) { super(stage); this.name = "KaiProviderError"; }
}

export function remainingKaiBudget(startedAt: number, capMs = KAI_PROVIDER_BUDGET_MS) {
  const remaining = Math.min(capMs, KAI_REQUEST_BUDGET_MS - Math.max(0, Date.now() - startedAt));
  if (remaining <= 0) throw new KaiProviderError("provider_timeout");
  return remaining;
}

/** Abort the network and bound the entire operation, including a stalled response body. */
export async function withinKaiDeadline<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  budgetMs: number,
  stage = "provider_timeout",
): Promise<T> {
  if (!Number.isFinite(budgetMs) || budgetMs <= 0) throw new KaiProviderError(stage);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new KaiProviderError(stage));
        controller.abort();
      }, budgetMs);
    });
    return await Promise.race([operation(controller.signal), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
