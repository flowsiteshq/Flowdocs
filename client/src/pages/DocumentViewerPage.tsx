import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Maximize2, Minus, Plus, Scan, ShieldCheck } from "lucide-react";
import { useRoute, Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import "./document-viewer.css";

GlobalWorkerOptions.workerSrc = workerUrl;
type Version = "original" | "signed";
const pdfUrl = (id: number, version: Version) => "/api/documents/" + id + "/pdf?version=" + version;

export function PdfViewer({ url }: { url: string }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState<number | "fit" | "page">("page");
  const [width, setWidth] = useState(600);
  const [height, setHeight] = useState(600);
  const [effectiveZoom, setEffectiveZoom] = useState(100);
  const [error, setError] = useState(false);
  const [rendered, setRendered] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const task = getDocument({ url, cMapUrl: "/pdf-assets/cmaps/", cMapPacked: true, standardFontDataUrl: "/pdf-assets/standard_fonts/", wasmUrl: "/pdf-assets/wasm/", iccUrl: "/pdf-assets/iccs/" });
    let active = true;
    task.promise.then(doc => { if (active) setPdf(doc); }).catch(() => { if (active) setError(true); });
    return () => { active = false; void task.destroy().catch(() => {}); };
  }, [url]);
  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(([entry]) => {setWidth(Math.max(100, entry.contentRect.width - 8));setHeight(Math.max(100, entry.contentRect.height - 8));});
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!pdf || !canvas.current) return;
    let active = true;
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]> | undefined;
    setRendered(false);
    void pdf.getPage(page).then(async p => {
      if (!active || !canvas.current) return;
      const base = p.getViewport({ scale: 1 });
      const scale = zoom === "fit" ? Math.min(2, width / base.width) : zoom === "page" ? Math.min(2, width / base.width, height / base.height) : zoom / 100;
      setEffectiveZoom(Math.round(scale * 100));
      const viewport = p.getViewport({ scale });
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12000000 / (viewport.width * viewport.height)));
      const c = canvas.current;
      c.width = Math.max(1, Math.floor(viewport.width * ratio)); c.height = Math.max(1, Math.floor(viewport.height * ratio));
      c.style.width = viewport.width + "px"; c.style.height = viewport.height + "px";
      task = p.render({ canvas: c, canvasContext: c.getContext("2d")!, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
      await task.promise;
      if (active) setRendered(true);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; task?.cancel(); };
  }, [pdf, page, zoom, width, height]);
  const changeZoom = (delta: number) => setZoom(Math.min(300, Math.max(25, Math.round((effectiveZoom + delta) / 5) * 5)));
  return <div className="fd-pdf-viewer">
    <div className="fd-pdf-toolbar">
      <div className="fd-pdf-controls">
        <button title="Previous page" aria-label="Previous page" disabled={!pdf || page === 1} onClick={() => setPage(p => p - 1)}><ChevronLeft size={18}/></button>
        <span className="fd-pdf-page-count">Page <strong>{page}</strong> of {pdf?.numPages ?? "—"}</span>
        <button title="Next page" aria-label="Next page" disabled={!pdf || page >= pdf.numPages} onClick={() => setPage(p => p + 1)}><ChevronRight size={18}/></button>
      </div>
      <div className="fd-pdf-controls">
        <button title="Zoom out" aria-label="Zoom out" disabled={!pdf || effectiveZoom <= 25} onClick={() => changeZoom(-25)}><Minus size={18}/></button>
        <span className="fd-pdf-zoom" aria-live="polite">{effectiveZoom}%</span>
        <button title="Zoom in" aria-label="Zoom in" disabled={!pdf || effectiveZoom >= 300} onClick={() => changeZoom(25)}><Plus size={18}/></button>
        <button className={zoom === "page" ? "fd-pdf-active" : ""} aria-pressed={zoom === "page"} title="Fit entire page" disabled={!pdf} onClick={() => setZoom("page")}><Scan size={16}/> <span>Fit page</span></button>
        <button className={zoom === "fit" ? "fd-pdf-active" : ""} aria-pressed={zoom === "fit"} title="Fit to width" disabled={!pdf} onClick={() => setZoom("fit")}><Maximize2 size={16}/> <span>Fit width</span></button>
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer" className="fd-pdf-open"><ExternalLink size={16}/> Open PDF in new tab</a>
    </div>
    <div className="fd-pdf-frame" ref={frame} aria-busy={!rendered && !error}>
      {error ? <div className="fd-pdf-message"><FileText size={32}/><h2>Preview unavailable</h2><p>You can still open or download the PDF using the controls above.</p><a href={url} target="_blank" rel="noopener noreferrer">Open PDF <ExternalLink size={15}/></a></div> : <>
        {!rendered && <div className="fd-pdf-loading" role="status">Loading page…</div>}
        <div className="fd-pdf-paper" style={{visibility: rendered ? "visible" : "hidden"}}><canvas ref={canvas} aria-label={"PDF page " + page}/></div>
      </>}
    </div>
  </div>;
}

export function DocumentReader({ id, title, hasOriginal, hasSigned, embedded = false }: { id: number; title: string; hasOriginal: boolean; hasSigned: boolean; embedded?: boolean }) {
  const [version, setVersion] = useState<Version>(hasSigned ? "signed" : "original");
  const url = pdfUrl(id, version);
  return <section aria-label="Document preview" className={"fd-document-reader" + (embedded ? " fd-document-reader-embedded" : "")}>
    {embedded ? <header className="fd-reader-inline-header"><div><h2><FileText size={19}/> Document preview</h2><p>{version === "signed" ? "Completed signed PDF" : "Original document"} · Read-only</p></div><div className="fd-reader-inline-actions"><Link href={"/documents/" + id + "/view"} className="fd-reader-expand"><Maximize2 size={16}/> Expand</Link><a className="fd-reader-download" href={url + "&download=1"} download><Download size={16}/> Download PDF</a></div></header> : <header className="fd-reader-header"><div><Link href={"/documents/" + id} className="back-link"><ArrowLeft size={16}/> Back to document</Link><div className="fd-reader-name"><span className="fd-reader-icon"><FileText size={23}/></span><div><p className="eyebrow">DOCUMENT VIEWER</p><h1>{title}</h1><p>{version === "signed" ? "Completed signed PDF" : "Original document"} · Read-only</p></div></div></div><a className="fd-reader-download" href={url + "&download=1"} download><Download size={18}/> Download {version === "signed" ? "signed" : "original"} PDF</a></header>}
    <div className="fd-reader-versions"><div role="group" aria-label="Document version">{hasOriginal && <button aria-pressed={version === "original"} onClick={() => setVersion("original")}>Original PDF</button>}{hasSigned && <button aria-pressed={version === "signed"} onClick={() => setVersion("signed")}><ShieldCheck size={16}/> Signed PDF</button>}</div><span><ShieldCheck size={15}/> Secure workspace preview</span></div>
    <PdfViewer key={url} url={url}/>
  </section>;
}
export default function DocumentViewerPage() {
  const [, params] = useRoute("/documents/:id/view");
  const id = Number(params?.id);
  const valid = Number.isSafeInteger(id) && id > 0;
  const detail = trpc.documents.detail.useQuery({ id: valid ? id : 1 }, { enabled: valid });
  const doc = detail.data?.document;
  if (valid && detail.isLoading) return <p className="p-6">Opening document…</p>;
  if (!doc || (!doc.fileKey && !doc.completionKey)) return <div className="fd-document-reader"><Link href={doc ? "/documents/" + id : "/documents"} className="back-link"><ArrowLeft size={16}/> Back to documents</Link><div className="fd-pdf-message"><FileText size={32}/><h2>{doc ? "No PDF saved yet" : "Document unavailable"}</h2><p>{doc ? "Prepare or save a PDF before opening a preview." : "This document could not be found in your workspace."}</p></div></div>;
  return <DocumentReader key={id} id={id} title={doc.title} hasOriginal={!!doc.fileKey} hasSigned={!!doc.completionKey}/>;
}
