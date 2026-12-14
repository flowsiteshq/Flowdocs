const topics = [
  [
    "Payment",
    /[$€£]|\b(pay(?:ment|able|s)?|fees?|invoice|deposit|refunds?)\b/i,
    "Check who pays, when payment is due and whether any amount is refundable.",
  ],
  [
    "Deadlines and renewal",
    /\b(days?|hours?|months?|years?|notice|renew\w*|expir\w*|deadline|within|no later than)\b/i,
    "Find the event that starts the clock. Check the notice period and how to give notice.",
  ],
  [
    "Ending the agreement",
    /\b(terminat\w*|cancel\w*|withdraw\w*)\b/i,
    "Check who can end the agreement and which duties continue afterward.",
  ],
  [
    "Responsibilities",
    /\b(must|shall|required|responsible|agrees? to|may not)\b/i,
    "Identify the person named before the action. Look for conditions, exceptions and prohibitions.",
  ],
  [
    "Confidentiality",
    /\b(confidential\w*|disclos\w*|non-disclosure)\b/i,
    "Check what information is covered, who may receive it and for how long.",
  ],
] as const;

export function reviewPage(text: string) {
  const sentences = Array.from(
    new Set(
      text
        .replace(/\s+/g, " ")
        .trim()
        .split(/(?<=[.!?])\s+/),
    ),
  );
  return topics.flatMap(([title, pattern, hint]) => {
    const quotes = sentences.filter((sentence) => pattern.test(sentence));
    return quotes.length ? [{ title, hint, quotes }] : [];
  });
}
