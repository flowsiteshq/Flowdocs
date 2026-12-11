import { useEffect,useRef,useState } from "react";
import {getDocument,GlobalWorkerOptions,type PDFDocumentProxy} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
GlobalWorkerOptions.workerSrc=workerUrl;
export default function PreparePdfCanvas({url,page,displayWidth,onReady}:{url:string;page:number;displayWidth?:number;onReady:(ready:boolean)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null),[doc,setDoc]=useState<PDFDocumentProxy|null>(null),[error,setError]=useState(false);
  useEffect(()=>{let active=true;setDoc(null);setError(false);onReady(false);const task=getDocument({url,cMapUrl:"/pdf-assets/cmaps/",cMapPacked:true,standardFontDataUrl:"/pdf-assets/standard_fonts/",wasmUrl:"/pdf-assets/wasm/",iccUrl:"/pdf-assets/iccs/"});
    task.promise.then(d=>{if(active)setDoc(d)}).catch(()=>{if(active)setError(true)});
    return()=>{active=false;void task.destroy().catch(()=>{})}
  },[url,onReady]);
  useEffect(()=>{if(!doc||!canvas.current)return;let active=true;let render:ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]>|undefined;onReady(false);
    doc.getPage(page).then(async p=>{if(!active||!canvas.current)return;const base=p.getViewport({scale:1}),scale=Math.max(.6,Math.min(Math.max(1,(displayWidth??700)/base.width)*Math.min(2,window.devicePixelRatio||1),3600/base.width,4400/base.height));const viewport=p.getViewport({scale});const c=canvas.current;c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);render=p.render({canvas:c,canvasContext:c.getContext("2d")!,viewport});await render.promise;if(active)onReady(true)}).catch(()=>{if(active)setError(true)});
    return()=>{active=false;render?.cancel()}
  },[doc,page,displayWidth,onReady]);
  return error?<div className="fd-prepare-pdf-error">PDF preview unavailable. Reopen or replace the source PDF before preparing.</div>:<canvas className="fd-prepare-pdf-canvas" ref={canvas} aria-label={"PDF page "+page}/>;
}
