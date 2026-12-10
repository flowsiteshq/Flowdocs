import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Download, FileSignature, ImageUp, PenLine, RotateCcw, ShieldCheck, Sparkles, Type, Undo2, Check } from "lucide-react";
import { Link } from "wouter";
import { paintSignature, signatureImage, typedSignatureImage } from "@/lib/signatureDrawing";
import { hasSignatureInk, signaturePoint, SIGNATURE_INKS, SIGNATURE_PENS, SIGNATURE_STYLES, type SignatureStroke, type SignatureInk, type SignaturePen, type SignatureStyle } from "../../../shared/signatureStrokes";
import { toast } from "sonner";
import "./signature-studio-page.css";

type Method="type"|"draw"|"upload";
export default function SignatureStudioPage(){
  const [method,setMethod]=useState<Method>("type"),[name,setName]=useState(""),[style,setStyle]=useState<SignatureStyle>("classic");
  const [ink,setInk]=useState<SignatureInk>("black"),[pen,setPen]=useState<SignaturePen>("medium");
  const [typed,setTyped]=useState(""),[original,setOriginal]=useState(""),[refined,setRefined]=useState(""),[adopted,setAdopted]=useState<"original"|"refined">("original");
  const [upload,setUpload]=useState<{url:string;extension:"png"|"jpg"}|null>(null),[reading,setReading]=useState(false),[strokeCount,setStrokeCount]=useState(0);
  const canvas=useRef<HTMLCanvasElement>(null),strokes=useRef<SignatureStroke[]>([]),pointer=useRef<number|null>(null),file=useRef<HTMLInputElement>(null),revision=useRef(0);
  useEffect(()=>{setTyped(typedSignatureImage(name,style,ink))},[name,style,ink]);
  useEffect(()=>{if(method==="draw"&&canvas.current)paintSignature(canvas.current,strokes.current,false,{ink,pen});if(hasSignatureInk(strokes.current)){setOriginal(signatureImage(strokes.current,false,{ink,pen}));setRefined(current=>current?signatureImage(strokes.current,true,{ink,pen}):"")}},[method,ink,pen]);
  const repaint=()=>{if(canvas.current)paintSignature(canvas.current,strokes.current,false,{ink,pen})};
  const refresh=()=>{setStrokeCount(strokes.current.length);setOriginal(hasSignatureInk(strokes.current)?signatureImage(strokes.current,false,{ink,pen}):"");setRefined("");setAdopted("original");repaint()};
  const start=(e:PointerEvent<HTMLCanvasElement>)=>{
    if(e.button!==0||pointer.current!==null||strokes.current.length>=200)return;
    e.preventDefault();pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);
    strokes.current.push([signaturePoint(e.clientX,e.clientY,e.currentTarget.getBoundingClientRect())]);setStrokeCount(strokes.current.length);setOriginal("");setRefined("");setAdopted("original");repaint();
  };
  const move=(e:PointerEvent<HTMLCanvasElement>)=>{
    if(pointer.current!==e.pointerId)return;
    const s=strokes.current.at(-1);if(!s||s.length>=4000)return;
    const next=signaturePoint(e.clientX,e.clientY,e.currentTarget.getBoundingClientRect());const prev=s.at(-1);
    if(!prev||Math.hypot(next.x-prev.x,next.y-prev.y)>=.2){s.push(next);repaint()}
  };
  const stop=(e:PointerEvent<HTMLCanvasElement>)=>{if(pointer.current!==e.pointerId)return;if(e.type==="pointerup")move(e);pointer.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);refresh()};
  const chooseFile=async(f:File)=>{
    const version=++revision.current;setUpload(null);setReading(true);
    try{
      if(!["image/png","image/jpeg"].includes(f.type)||f.size>5_000_000)throw Error("Choose a PNG or JPG under 5 MB.");
      const bitmap=await createImageBitmap(f);bitmap.close();
      const url=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=reject;r.readAsDataURL(f)});
      if(version===revision.current)setUpload({url,extension:f.type==="image/png"?"png":"jpg"});
    }catch(e){if(version===revision.current)toast.error(e instanceof Error?e.message:"Unable to open the image.")}
    finally{if(version===revision.current)setReading(false);if(file.current)file.current.value=""}
  };
  const preview=method==="type"?typed:method==="draw"?(adopted==="refined"?refined:original):upload?.url??"";
  const [downloadUrl,setDownloadUrl]=useState("");
  useEffect(()=>{
    if(!preview){setDownloadUrl("");return}
    const [header,data]=preview.split(",");
    const mime=header.includes("image/jpeg")?"image/jpeg":"image/png";
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type:mime}));
    setDownloadUrl(url);
    return()=>URL.revokeObjectURL(url);
  },[preview]);
  const methodOptions=[{id:"type" as const,label:"Type",description:"Choose a signature style",Icon:Type},{id:"draw" as const,label:"Draw",description:"Use your mouse or finger",Icon:PenLine},{id:"upload" as const,label:"Upload",description:"Use your own signature image",Icon:ImageUp}];
  return <div className="fd-signature-workspace">
    <header className="fd-sig-hero"><div><span>FLOWDOCS SIGNATURE STUDIO</span><h1>Your signature, your style.</h1><p>Design a personal signature to use when you choose to sign an agreement.</p></div><FileSignature size={46} aria-hidden="true"/></header>
    <div className="fd-sig-grid">
      <section className="fd-sig-card">
        <h2>Create your signature</h2><p>Choose one of three ways to create or prepare your own signature.</p>
        <div className="fd-sig-methods" role="group" aria-label="Signature method">{methodOptions.map(({id,label,description,Icon})=><button key={id} aria-pressed={method===id} onClick={()=>{if(pointer.current===null)setMethod(id)}}><Icon size={22}/><strong>{label}</strong><small>{description}</small></button>)}</div>
        {method!=="upload"&&<div className="fd-sig-options"><div><span>Ink color</span><div className="fd-sig-inks">{SIGNATURE_INKS.map(option=><button key={option.id} title={option.name} aria-label={option.name} aria-pressed={ink===option.id} onClick={()=>{if(pointer.current===null)setInk(option.id)}}><i style={{background:option.color}}/></button>)}</div></div>{method==="draw"&&<div><span>Pen thickness</span><div className="fd-sig-pens">{SIGNATURE_PENS.map(option=><button key={option.id} aria-pressed={pen===option.id} onClick={()=>{if(pointer.current===null)setPen(option.id)}}>{option.name}</button>)}</div></div>}</div>}
        {method==="type"&&<>
          <label>Your name<input value={name} maxLength={120} placeholder="Enter your own name" onChange={e=>setName(e.target.value)}/></label>
          <div className="fd-sig-styles" role="group" aria-label="Signature typeface">{SIGNATURE_STYLES.map(option=><button key={option.id} aria-pressed={style===option.id} onClick={()=>setStyle(option.id)}><span style={{font:option.font+" 24px "+option.family}}>Aa</span><small>{option.name}</small></button>)}</div>
        </>}
        {method==="draw"&&<>
          <div className="fd-sig-drawing"><span>Draw your own signature here</span><canvas ref={canvas} width={960} height={420} aria-label="Signature drawing canvas" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}/><div className="fd-sig-draw-actions"><button disabled={!strokeCount} onClick={()=>{if(pointer.current===null){strokes.current.pop();refresh()}}}><Undo2 size={16}/> Undo</button><button disabled={!strokeCount} onClick={()=>{if(pointer.current===null){strokes.current=[];refresh()}}}><RotateCcw size={16}/> Clear</button><button className="fd-sig-primary" disabled={!original} onClick={()=>{if(pointer.current===null){setRefined(signatureImage(strokes.current,true,{ink,pen}));setAdopted("original")}}}><Sparkles size={16}/> Refine signature</button></div></div>
          {refined&&<div className="fd-sig-comparison"><strong>Compare and choose</strong><p>Refinement gently smooths pointer jitter without inventing letters or changing your signature shape.</p><div>{([{id:"original",url:original},{id:"refined",url:refined}] as const).map(item=><button key={item.id} aria-pressed={adopted===item.id} onClick={()=>setAdopted(item.id)}><span>{item.id==="original"?"Original":"Refined"}{adopted===item.id&&<Check size={16}/>}</span><img src={item.url} alt={item.id+" signature"}/></button>)}</div></div>}
        </>}
        {method==="upload"&&<div className="fd-sig-upload"><ImageUp size={34}/><strong>{reading?"Reading image…":upload?"Signature image ready":"Upload your own signature"}</strong><p>PNG or JPG up to 5 MB. A transparent PNG looks best on a document.</p><input hidden ref={file} type="file" accept="image/png,image/jpeg" onChange={e=>{const f=e.target.files?.[0];if(f)void chooseFile(f)}}/><button disabled={reading} onClick={()=>file.current?.click()}>{upload?"Replace image":"Choose image"}</button>{upload&&<button onClick={()=>{revision.current++;setUpload(null)}}>Remove image</button>}</div>}
      </section>
      <aside className="fd-sig-card fd-sig-preview-card"><h2>Signature preview</h2><p>Review the exact image before downloading.</p><div className="fd-sig-preview">{preview?<img src={preview} alt="Your signature preview"/>:<span>Your signature will appear here</span>}</div>
        <div className="fd-sig-paper"><small>SIGNATURE PLACEMENT PREVIEW</small><div className="fd-sig-paper-lines"><i/><i/><i/></div><div className="fd-sig-paper-mark">{preview&&<img src={preview} alt="Signature displayed on a sample signature line"/>}</div><b>Your signature</b></div>
        {downloadUrl&&preview?<a href={downloadUrl} download={"flowdocs-signature."+(method==="upload"?upload?.extension:"png")} className="fd-sig-download"><Download size={18}/> Download signature image</a>:<button className="fd-sig-download" disabled><Download size={18}/> Download signature image</button>}
        <div className="fd-sig-privacy"><ShieldCheck size={20}/><div><strong>Private by design</strong><p>This studio does not sign or send an agreement. Your design stays in this page until you download it. To use it, upload the downloaded image when signing a document and approve the signature there.</p></div></div>
        <Link href="/settings/branding" className="fd-sig-brand-link">Design your company seal</Link>
      </aside>
    </div>
  </div>
}
