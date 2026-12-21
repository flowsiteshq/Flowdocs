import { useEffect,useRef,useState } from "react";
import type {PDFDocumentProxy} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

export default function PreparePdfCanvas({url,page,displayWidth,onReady,pageRef,docRef}:{url:string;page:number;displayWidth?:number;docRef?:{current:PDFDocumentProxy|null};pageRef?:{current:import("pdfjs-dist").PDFPageProxy|null};onReady:(ready:boolean)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null),[doc,setDoc]=useState<PDFDocumentProxy|null>(null),[error,setError]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{let active=true;setDoc(null);setError(false);onReady(false);let task:import("pdfjs-dist").PDFDocumentLoadingTask|undefined;
    const timeout=setTimeout(()=>{if(active){setError(true);active=false;void task?.destroy().catch(()=>{})}},45000);
    void import("pdfjs-dist/legacy/build/pdf.mjs").then(({getDocument,GlobalWorkerOptions})=>{
      if(!active)return;
      GlobalWorkerOptions.workerSrc=workerUrl;
      task=getDocument({url,cMapUrl:"/pdf-assets/cmaps/",cMapPacked:true,standardFontDataUrl:"/pdf-assets/standard_fonts/",wasmUrl:"/pdf-assets/wasm/",iccUrl:"/pdf-assets/iccs/"});
    return task.promise.then(d=>{if(active)setDoc(d)});
    }).catch(()=>{if(active)setError(true)}).finally(()=>clearTimeout(timeout));
    return()=>{active=false;clearTimeout(timeout);void task?.destroy().catch(()=>{})}
  },[url,onReady,attempt]);
  useEffect(()=>{if(!doc||!canvas.current)return;let active=true;let render:ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]>|undefined;onReady(false);
    doc.getPage(page).then(async p=>{if(!active||!canvas.current)return;const base=p.getViewport({scale:1}),scale=Math.max(.6,Math.min(Math.max(1,(displayWidth??700)/base.width)*Math.min(2,window.devicePixelRatio||1),3600/base.width,4400/base.height));const viewport=p.getViewport({scale});const c=canvas.current;c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);render=p.render({canvas:c,canvasContext:c.getContext("2d")!,viewport});await render.promise;if(active){if(pageRef)pageRef.current=p;if(docRef)docRef.current=doc;onReady(true)}}).catch(()=>{if(active)setError(true)});
    return()=>{active=false;render?.cancel()}
  },[doc,page,displayWidth,onReady]);
  return error?<div className="fd-prepare-pdf-error"><div role="alert"><strong>Your PDF is saved.</strong><p>The preview couldn’t load. Try again here without uploading another copy.</p><button type="button" onClick={()=>{setError(false);setDoc(null);retry(n=>n+1)}}>Retry preview</button> · <a href={url} target="_blank" rel="noopener noreferrer">Open original PDF</a></div></div>:<canvas className="fd-prepare-pdf-canvas" ref={canvas} aria-label={"PDF page "+page}/>;
}
