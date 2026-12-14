import { useEffect, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { reviewPage } from "../../../shared/signingReview";

type Props = {
  doc: PDFDocumentProxy;
  page: number;
  missing: number;
  next: () => void;
  busy: boolean;
};

export function SigningReview({ doc, page, missing, next, busy }: Props) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{
    doc: PDFDocumentProxy;
    page: number;
    text: string;
  }>();
  useEffect(() => {
    if (!open) return;
    let current = true;
    doc
      .getPage(page)
      .then((p) => p.getTextContent())
      .then(({ items }) => {
        const text = items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ")
          .trim();
        if (current) setResult({ doc, page, text });
      })
      .catch(() => {
        if (current) setResult({ doc, page, text: "" });
      });
    return () => {
      current = false;
    };
  }, [doc, page, open]);

  const text =
    result?.doc === doc && result.page === page ? result.text : undefined;
  const groups = open && text ? reviewPage(text) : [];
  return (
    <details
      onToggle={(event) => setOpen(event.currentTarget.open)}
      style={{
        padding: 12,
        marginBottom: 12,
        background: "#f0f6ff",
        color: "#143051",
        borderRadius: 10,
        overflowWrap: "anywhere",
      }}
    >
      <summary style={{ cursor: "pointer", fontWeight: 600 }}>
        Kai · Review page {page}
      </summary>
      {open && (
        <>
          <p>
            These keyword matches stay in this browser. Read the original PDF
            for context. Scans and tables may be missed or read out of order.
          </p>
          <div role="status">
            {text === undefined
              ? "Reading this page…"
              : !text
                ? "Text unavailable. Review the page visually."
                : groups.length
                  ? "Expand a topic to check the wording."
                  : "No matching phrases found. Other obligations may apply."}
          </div>
          <div style={{ maxHeight: "35vh", overflowY: "auto" }}>
            {groups.map(({ title, hint, quotes }) => (
              <details key={title} style={{ paddingBlock: 8 }}>
                <summary style={{ cursor: "pointer" }}>
                  {title} ({quotes.length})
                </summary>
                <p>{hint}</p>
                {quotes.map((quote, i) => (
                  <blockquote
                    key={i}
                    style={{
                      borderLeft: "3px solid #7da8eb",
                      paddingLeft: 10,
                      marginBlock: 10,
                    }}
                  >
                    {quote}
                  </blockquote>
                ))}
              </details>
            ))}
          </div>
          {missing > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={next}
              style={{
                background: "#164db1",
                color: "white",
                borderRadius: 8,
                padding: 12,
                marginTop: 10,
              }}
            >
              Next required field ({missing} left)
            </button>
          )}
        </>
      )}
    </details>
  );
}
