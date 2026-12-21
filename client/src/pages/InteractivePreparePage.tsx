import { remainingTemplateMarkers } from "../../../shared/studioTemplateFill";
import { FIELD_PAGE_WIDTH, FIELD_PAGE_HEIGHT, MIN_FIELD_WIDTH, MIN_FIELD_HEIGHT, fieldPercentSize, moveFieldGeometry, normalizeFieldGeometry, resizeFieldGeometry, type FieldGeometry } from "../../../shared/fieldGeometry";
import "./prepare-field-sizing.css";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, ArrowRight, CalendarDays, ChevronRight, CircleAlert, FileText, PenLine, Plus, Signature, Type, Upload, Maximize2, Move, Stamp, Trash2, Image as ImageIcon, User, Building2, Mail, BriefcaseBusiness, Hash, SquareCheck, Minus, Scan, ZoomIn, ZoomOut, Eye } from "lucide-react";
import { ChangeEvent, PointerEvent, useEffect, useRef, useState, lazy, Suspense } from "react";
import { toast } from "sonner";
import { useLocation, useRoute } from "wouter";

import PreparedDocumentPreview,{type PreparedPreview} from "@/components/PreparedDocumentPreview";
import { Seal } from "./BrandCenter";
import { MAX_DRAFT_SIGNERS, signerColor, signerLabel, resolveDraftSigners, resolveFieldSigner, missingSignerFields, type DraftSigner } from "../../../shared/draftSigners";
import { preparePageWidth, prepareZoomPercent, stepPrepareZoom, PREPARE_MIN_ZOOM, PREPARE_MAX_ZOOM, type PrepareZoom } from "../../../shared/prepareZoom";
import { initialSealGeometry } from "../../../shared/sealPlacement";
import { adjacentDocumentPage, clampDocumentPage, documentPageCount } from "../../../shared/documentPagination";
const PreparePdfCanvas=lazy(()=>import("../components/PreparePdfCanvas"));
const sealTool={type:"seal" as const,label:"Company seal",icon:Stamp};
const logoTool={type:"logo" as const,label:"Company logo",icon:ImageIcon};
const isBrand=(type:string)=>type==="seal"||type==="logo";
const tools = [
  { type: "signature" as const, label: "Signature", icon: Signature },
  { type: "initials" as const, label: "Initials", icon: PenLine },
  { type: "date" as const, label: "Date signed", icon: CalendarDays },
  { type: "text" as const, label: "Text field", icon: Type },
  { type: "text" as const, label: "Full name", icon: User },
  { type: "text" as const, label: "Company name", icon: Building2 },
  { type: "text" as const, label: "Email", icon: Mail },
  { type: "text" as const, label: "Job title", icon: BriefcaseBusiness },
  { type: "text" as const, label: "Number field", icon: Hash },
  { type: "text" as const, label: "Checkbox", icon: SquareCheck },
];


type Blank = FieldGeometry & {page:number;label:string;include:boolean};
type Hint = {x:number;right:number;y:number;str:string};
function findBlanks(data:Uint8ClampedArray,w:number,h:number,hints:Hint[],occupied:FieldGeometry[],page:number,seeds:{x:number;y:number;r:number;label?:string;height?:number;native?:boolean}[]=[]){
  const ink=new Uint8Array(w*h), found:Blank[]=[];
  for(let i=0;i<ink.length;i++) ink[i]=+(data[4*i+3]>100 && data[4*i]+data[4*i+1]+data[4*i+2]<691);
  const spans:typeof seeds=[];
  const edges=(x:number,y:number)=>{for(let d=-2;d<=2;d++)if(ink[(y+5)*w+x+d]||ink[(y-5)*w+x+d])return true;return false};
  for(let y=8;y<h-6;y++){
    const row=y*w;
    for(let x=0;x<w;x++){
      if(!ink[row+x]) continue;
      const start=x;let last=x;
      while(x<w && x-last<=3){if(ink[row+x])last=x;x++}
      if(last-start<12)continue;
      let count=0;for(let j=start;j<=last;j++)count+=ink[row+j];
      if(count<(last-start)*.87)continue;
      if(spans.slice(-12).some(s=>y-s.y<=4&&Math.abs(s.x-start)<5&&Math.abs(s.r-last)<5))continue;
      let left=start;
      for(let j=start+14;j<last-12;j++){
        if(edges(j,y)&&[1,-1].some(dir=>[4,7,10,13,16,19,22].every(d=>ink[(y+dir*d)*w+j]))){
          spans.push({x:left,r:j,y});left=j;j+=10;
        }
      }
      spans.push({x:left,r:last,y});
    }
  }
  const overlaps=(a:FieldGeometry,b:FieldGeometry)=> (a.x===b.x&&a.y===b.y)||a.x+.95<b.x+b.width/6&&b.x+.95<a.x+a.width/6&&a.y+.95<b.y+b.height/8&&b.y+.95<a.y+a.height/8;

  // Identify ruled rows before looking for individual underlines.
  const rules:number[]=[];
  for(let y=0;y<h;y++){
    let n=0;for(let x=0;x<w;x++)n+=ink[y*w+x];
    if(n>w*.73&&y-(rules.at(-1)??-10)>4)rules.push(y);
  }
  const bands:{top:number;bottom:number}[]=[];
  function suggest(x:number,y:number,right:number,bottom:number,label="Text field"){
    if(right-x<5||bottom-y<6)return;
    const field=normalizeFieldGeometry({x:Math.round(x*100/w),y:Math.round(y*100/h),width:Math.max(8,(right-Math.round(x*100/w)*w/100)*600/w-1),height:Math.min(46,(bottom-Math.round(y*100/h)*h/100)*800/h-1)});
    if(![...occupied,...found].some(a=>overlaps(a,field)))found.push({...field,page,label,include:true});
  }
  for(const a of hints)if(/^[!☐□]$/.test(a.str.trim())&&hints.some(b=>b.x>=a.right-2&&b.x<a.right+14&&Math.abs(b.y-a.y)<4))suggest(a.x,a.y-12,a.x+14,a.y+2,"Checkbox");
  for(let i=1;i<rules.length;i++){
    const top=rules[i-1],bottom=rules[i],dy=bottom-top;
    if(dy<12||dy>164)continue;
    const cuts:number[]=[];
    for(let x=1;x<w-1;x++){
      let n=0;for(let y=top+2;y<bottom-1;y++)if(ink[y*w+x])n++;
      if(n>(dy-3)*.85&&x-(cuts.at(-1)??-10)>5)cuts.push(x);
    }
    if(cuts.length<2||cuts[cuts.length-1]-cuts[0]<w*.65)continue;
    bands.push({top,bottom});
    for(let j=1;j<cuts.length;j++){
      const left=cuts[j-1],right=cuts[j];
      const words=hints.filter(a=>a.y>top+2&&a.y<bottom&&a.x>=left-2&&a.x<right-2&&a.str.trim()&&!/^[()]$/.test(a.str.trim()));
      if(!words.length){
        let pixels=0;
        for(let yy=top+4;yy<bottom-3;yy++)for(let xx=left+4;xx<right-3;xx++)pixels+=ink[yy*w+xx];
        if(pixels<12)suggest(left+3,top+2,right,bottom);
        continue;
      }
      const base=Math.max(...words.map(a=>a.y));
      const line=words.filter(a=>a.y>=base-4).sort((a,b)=>a.x-b.x);
      if(line.some(a=>/^[!☐□]$/.test(a.str.trim()))){
        const last=line[line.length-1];
        if(last.str.includes("?")&&right-last.right>80)suggest(last.right+6,top,right,bottom);
        continue;
      }
      if(dy<26&&cuts.length>=5&&j===1&&line[0].str.includes("%"))continue;
      if(dy<26&&cuts.length>=5&&!hints.some(a=>a.y>top&&a.y<bottom&&a.str.includes("%")))continue;
      
      if(cuts.length>5&&hints.some(a=>a.y>top&&a.y<bottom&&/^(GPA|from|to|attended)$/i.test(a.str.trim()))&&words.some(a=>a.y>bottom-16))continue;
      for(let t=0;t<line.length;t++){
        const a=line[t],end=line[t+1]?.x??right;
        if(/^(From|To|Begin|End)$/i.test(a.str.trim())||bottom-base<12){
          if(end-a.right>35)suggest(a.right+6,Math.max(top,base-15),end,bottom);
        }else if(end-a.x>=46){
          suggest(a.x,base+3,end,bottom,/^(full |applicant )?name$/i.test(a.str)?"Full name":"Text field");
        }
      }
    }
  }
  const rows=new Map<number,typeof spans>();
  for(const s of spans){const bucket=Math.floor(s.x/8);if(!rows.has(bucket))rows.set(bucket,[]);rows.get(bucket)!.push(s)}
  for(const s of [...seeds,...spans]){
    if(!s.native&&bands.some(b=>s.y>=b.top-3&&s.y<=b.bottom+3))continue;const k=Math.floor(s.x/8),near=[...(rows.get(k-1)||[]),...(rows.get(k)||[]),...(rows.get(k+1)||[])].filter(t=>Math.abs(t.y-s.y)<=110).sort((a,b)=>Math.abs(a.y-s.y)-Math.abs(b.y-s.y));
    const len=s.r-s.x;
    const top=near.find(t=>s.y-t.y>=13&&s.y-t.y<=86&&Math.abs(t.x-s.x)<5&&Math.abs(t.r-s.r)<5);
    const box=top&&[s.x,s.r].every(x=>{
      let hits=0;for(let y=top.y+1;y<s.y;y++)for(let j=Math.max(0,x-2);j<=Math.min(w-1,x+2);j++)if(ink[y*w+j]){hits++;break}
      return hits>(s.y-top.y)*.65;
    });
    const square=box&&top&&Math.abs(len-(s.y-top.y))<8&&len<48;
    if(!s.native&&!square&&(len<40||len>w*.94))continue;
    if(!s.native&&!box&&near.some(t=>t.y>s.y&&t.y-s.y<=86&&Math.abs(t.x-s.x)<5&&Math.abs(t.r-s.r)<5&&edges(s.x,s.y)&&edges(s.r,s.y)))continue;
    let height=s.height??(box&&top?s.y-top.y:Math.min(34,Math.round(h*.023)));
    if(s.y<height||(!s.native&&!box&&s.y>h*.99))continue;
    let marks=0;
    for(let y=s.y-height+4;y<s.y-3;y++)for(let x=s.x+3;x<s.r-2;x++)marks+=ink[y*w+x];
    if(!s.native&&marks>Math.max(4,len*height*.009)){
      if(box)continue;
      height=Math.max(16,Math.round(h*.019));marks=0;
      for(let y=s.y-height+3;y<s.y-3;y++)for(let x=s.x+4;x<s.r-3;x++)marks+=ink[y*w+x];
      if(marks>Math.max(4,len*height*.01))continue;
    }
    const hint=hints.filter(a=>a.right<=s.x+10&&a.right>s.x-210&&a.y>=s.y-height-4&&a.y<s.y+10).sort((a,b)=>b.right-a.right)[0]?.str.toLowerCase()||"";
    const below=hints.find(a=>Math.abs(a.x-s.x)<20&&a.y>s.y&&a.y<s.y+24)?.str||"";const label=/signature/i.test(below)?"Signature":/^date$/i.test(below.trim())&&hints.some(a=>/signature/i.test(a.str)&&Math.abs(a.y-s.y)<24)?"Date signed":/initial/i.test(hint)?"Initials":s.label?s.label:square?"Checkbox":/signature|sign here|signed by/.test(hint)?"Signature":/initial/.test(hint)?"Initials":/date signed|signing date/.test(hint)?"Date signed":/e-?mail/.test(hint)?"Email":/company|organization/.test(hint)?"Company name":/name/.test(hint)?"Full name":"Text field";
    const field=normalizeFieldGeometry({x:s.x/w*100,y:(s.y-height)/h*100,width:len/w*600,height:height/h*800});
    if(![...occupied,...found].some(a=>overlaps(a,field)))found.push({...field,page,label,include:true});
    
  }
  // Compensate for rounding to whole percentage positions on tight grids.
  for(const f of found)for(const g of [...found,...occupied]){
    if(f===g)continue;
    const dx=(g.x-f.x)*6,dy=(g.y-f.y)*8;
    if(dx>=f.width||dy>=f.height||dx<=-g.width||dy<=-g.height)continue;
    if(dx>=MIN_FIELD_WIDTH&&f.width-dx<=6)f.width=Math.max(MIN_FIELD_WIDTH,dx-1);
    else if(dy>=MIN_FIELD_HEIGHT&&f.height-dy<=8)f.height=Math.max(MIN_FIELD_HEIGHT,dy-1);
  }
  return found;
}


async function inspectForm(pdf:import("pdfjs-dist").PDFPageProxy,occupied:FieldGeometry[]){
  const page=pdf.pageNumber,base=pdf.getViewport({scale:1});
  const viewport=pdf.getViewport({scale:Math.min(1200/base.width,2600/base.height)});
  const c=document.createElement("canvas"),w=c.width=Math.ceil(viewport.width),h=c.height=Math.ceil(viewport.height);
  const ctx=c.getContext("2d")!;
  try{
    await pdf.render({canvas:c,canvasContext:ctx,viewport}).promise;
    const hints:Hint[]=[],seeds:Parameters<typeof findBlanks>[6]=[],blocked=occupied.slice();
    const annotations=await pdf.getAnnotations().catch(()=>[]);
    for(const a of annotations){
      if(a.subtype!=="Widget"||!a.rect||a.hidden)continue;
      const [x1,y1,x2,y2]=viewport.convertToViewportRectangle(a.rect);
      const x=Math.min(x1,x2),r=Math.max(x1,x2),y=Math.max(y1,y2),height=Math.abs(y1-y2);
      if(r<=x||height<1||x<0||r>w||y>h)continue;
      if(a.readOnly||a.pushButton||(a.fieldValue&&a.fieldValue!=="Off"&&String(a.fieldValue).trim())){
        blocked.push(normalizeFieldGeometry({x:x/w*100,y:(y-height)/h*100,width:(r-x)/w*600,height:height/h*800}));continue;
      }
      seeds.push({x,r,y,height,native:true,label:a.fieldType==="Sig"?"Signature":a.checkBox?"Checkbox":undefined});
    }
    const text=await pdf.getTextContent().catch(()=>null);
    for(const item of text?.items??[]){
      if(!("str" in item)||!item.str.trim())continue;
      const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
      const unit=item.width*viewport.scale/item.str.length;
      hints.push({x,right:x+unit*item.str.split("_")[0].length,y,str:item.str.split("_")[0]});
      for(const match of item.str.matchAll(/_{3,}/g)){
        const left=Math.round(x+unit*match.index!);
        seeds.push({x:left,r:Math.round(left+unit*match[0].length),y:Math.round(y)});
      }
    }
    const items=findBlanks(ctx.getImageData(0,0,w,h).data,w,h,hints,blocked,page,seeds);
    if(!items.length)return {items,preview:""};
    const small=document.createElement("canvas");small.width=Math.min(700,w);small.height=Math.round(h*small.width/w);
    small.getContext("2d")!.drawImage(c,0,0,small.width,small.height);
    items.sort((a,b)=>a.y-b.y||a.x-b.x);return {items,preview:small.toDataURL("image/jpeg",.77)};
  }finally{c.width=c.height=0}
}
type FieldTool = (typeof tools)[number] | typeof sealTool | typeof logoTool;
type PlacedField = FieldTool & FieldGeometry & { page: number; isRequired:boolean; signerOrder?:number };
type FieldInteraction={index:number;pointerId:number;kind:"move"|"resize";clientX:number;clientY:number;geometry:FieldGeometry};


type PersonalBox=FieldGeometry & {page:number;label:string;answer:string};
async function filledCopy(source:Uint8Array,answers:PersonalBox[]){
  const {PDFDocument}=await import("pdf-lib");
  const out=await PDFDocument.load(source,{updateMetadata:false});
  const filled=answers.filter(b=>b.answer.trim());
  if(!filled.length)throw new Error("Fill at least one field before downloading.");
  if(out.getForm().getFields().length)out.getForm().flatten({updateFieldAppearances:false});
  for(const n of new Set(filled.map(f=>f.page))){
    const p=out.getPage(n-1),{x,y,width,height}=p.getCropBox();
    if(p.getRotation().angle%360)throw new Error("Rotate this page upright before filling.");
    const c=document.createElement("canvas");
    c.width=1800;c.height=Math.min(3500,Math.round(1800*height/width));
    const ctx=c.getContext("2d")!;
    for(const f of filled.filter(f=>f.page===n)){
      const left=f.x*c.width/100,top=f.y*c.height/100,w=f.width*c.width/600,h=f.height*c.height/800;
      ctx.save();ctx.translate(left,top);ctx.fillStyle="#0f2242";ctx.strokeStyle="#0f2242";
      if(f.label==="Checkbox"){
        ctx.lineWidth=Math.max(2,h*.11);ctx.beginPath();ctx.moveTo(w*.12,h*.46);ctx.lineTo(w*.4,h*.8);ctx.lineTo(w*.89,h*.14);ctx.stroke();
      }else{
        const style=f.label==="Signature"||f.label==="Initials"?"italic ":"";
        let size=Math.min(h*.8,c.width/44);
        const family=style?"serif":"sans-serif";
        ctx.font=style+size+"px "+family;
        size=Math.min(size,size*(w-3)/Math.max(1,ctx.measureText(f.answer).width));
        if(size<9)throw new Error("An answer on page "+n+" is too long. Shorten it or use another field.");
        ctx.font=style+size+"px "+family;ctx.textBaseline="middle";ctx.fillText(f.answer,1.5,h*.51,w-3);
      }
      ctx.restore();
    }
    const layer=await out.embedPng(c.toDataURL("image/png"));
    p.drawImage(layer,{x,y,width,height});c.width=c.height=0;
  }
  return out.save();
}

function FillMyself({doc,fields,title,close}:{doc:import("pdfjs-dist").PDFDocumentProxy;fields:PlacedField[];title:string;close:()=>void}){
  const [num,go]=useState(1),[zoom,scale]=useState(100);
  const [boxes,setBoxes]=useState<PersonalBox[]>(()=>fields.filter(f=>!isBrand(f.type)).map(f=>({...f,answer:""})));
  const [selected,pick]=useState(-1),[mode,tool]=useState("");
  const [image,setImage]=useState(""),[error,fail]=useState(""),[busy,wait]=useState(false);
  const [saved,mark]=useState(false);
  const scanned=useRef(new Set<number>()),dialog=useRef<HTMLDialogElement>(null);
  const active=boxes[selected];
  const filled=boxes.filter(f=>f.answer.trim()).length;
  const exit=()=>{if(!busy&&(saved||!filled||window.confirm("Close without downloading? Your answers will be lost.")))close()};
  useEffect(()=>{const el=dialog.current!;el.showModal();return()=>el.close()},[]);
  useEffect(()=>{
    if(!filled||saved)return;
    const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=""};
    window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard)
  },[filled,saved]);
  useEffect(()=>{
    let live=true;setImage("");fail("");pick(-1);tool("");
    void (async()=>{
      const pdf=await doc.getPage(num);if(!live)return;
      if(pdf.rotate%360)throw new Error("This page is rotated. Use an upright PDF for this page.");
      const base=pdf.getViewport({scale:1});
      const viewport=pdf.getViewport({scale:Math.min(1500/base.width,2600/base.height)});
      const c=document.createElement("canvas");c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);
      await pdf.render({canvas:c,canvasContext:c.getContext("2d")!,viewport}).promise;
      if(!live)return;
      const preview=c.toDataURL("image/jpeg",.94);c.width=c.height=0;
      if(!scanned.current.has(num)){
        const result=await inspectForm(pdf,boxes.filter(f=>f.page===num)).catch(()=>({items:[]}));
        if(!live)return;
        scanned.current.add(num);setBoxes(old=>[...old,...result.items.map(b=>({...b,answer:""}))]);
      }
      setImage(preview);
    })().catch(e=>{if(live)fail(e.message||"Page unavailable")});
    return()=>{live=false}
  },[num,doc]);
  function change(index:number,answer:string){
    setBoxes(old=>old.map((b,i)=>i===index?{...b,answer}:b));mark(false);fail("");
  }
  async function download(){
    wait(true);fail("");
    try{
      const bytes=await filledCopy(await doc.getData(),boxes);
      const link=document.createElement("a");link.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}));
      link.download=(title.replace(/\.pdf$/i,"")||"Document")+" - filled.pdf";
      document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);mark(true);
    }catch(e){fail(e instanceof Error?e.message:"Unable to download. Try again.")}finally{wait(false)}
  }

  return <dialog className="fd-personal" aria-label="Fill it myself" ref={dialog} onCancel={e=>{e.preventDefault();exit()}}>
    <style>{`
    dialog.fd-personal[open]{position:fixed;inset:0;margin:auto;display:flex;flex-direction:column;width:100vw;height:100dvh;max-width:100vw;max-height:100dvh;background:#e8eff7;color:#132747;padding:0;border:none}
    .fd-personal .personal-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:white;padding:9px 14px;border-bottom:1px solid #d4deeb}
    .fd-personal .personal-row button,.fd-personal .personal-row select,.fd-personal .personal-row input{background:white;color:#193558;border:1px solid #c2d3e5;border-radius:7px;padding:6px 10px;font-size:14px;min-width:0}
    .fd-personal .personal-row button:disabled{opacity:.45}
    .fd-personal .personal-row button.primary{background:#155cde;color:white}
    .fd-personal .personal-page input{position:absolute;appearance:none;min-width:0;min-height:0;border:1px solid #2572df80;background:#2676ff1a;padding:0;color:#102349;border-radius:1px;box-sizing:border-box;cursor:text}
    .fd-personal .personal-page input:focus{outline:2px solid #125fe9;background:white;z-index:2}
    .fd-personal .personal-page input[type=checkbox]{appearance:auto;margin:0;cursor:pointer;accent-color:#125fe9}
    `}</style>
    <div className="personal-row"><strong>Fill it myself</strong><span style={{flex:1,fontSize:13}}>{filled} filled · {saved?"Download started":"Answers stay in this tab"}</span>
      <button disabled={busy} onClick={exit}>Close</button>
      <button className="primary" disabled={!filled||busy||!image} onClick={download}>{busy?"Preparing…":"Download PDF"}</button></div>
    <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
    <div className="personal-row"><button disabled={num<=1} onClick={()=>go(num-1)}>Previous</button>
    <select aria-label="Page" value={num} onChange={e=>go(Number(e.target.value))}>{Array.from({length:doc.numPages},(_,i)=><option key={i} value={i+1}>Page {i+1} of {doc.numPages}</option>)}</select>
    <button disabled={num>=doc.numPages} onClick={()=>go(num+1)}>Next</button>
    <select aria-label="Zoom" value={zoom} onChange={e=>scale(Number(e.target.value))}>{[75,100,125,150,200].map(z=><option key={z} value={z}>{z}%</option>)}</select>
    <select aria-label="Add a field" value={mode} onChange={e=>{tool(e.target.value);pick(-1)}}><option value="">+ Add field</option>{["Text field","Checkbox","Signature","Initials","Date"].map(t=><option key={t}>{t}</option>)}</select>
    <small>{mode?"Click the page to place your field.":"Click a blue field to fill it. Blank fields stay empty."}</small></div>
    {active&&active.page===num&&<div className="personal-row"><strong>{active.label}</strong>
      {active.label!=="Checkbox"&&<input style={{flex:1}} aria-label="Edit selected answer" value={active.answer} placeholder={active.label==="Signature"?"Type your own signature":"Enter your answer"} onChange={e=>change(selected,e.target.value)}/>}
      <button onClick={()=>{setBoxes(old=>old.filter((_,i)=>i!==selected));pick(-1);mark(false)}}>Remove field</button></div>}
    </fieldset>
    {error&&<div role="alert" style={{background:"#fff2dc",padding:10}}>{error}</div>}
    <div key={num} style={{flex:1,overflow:"auto",padding:12,pointerEvents:busy?"none":"auto"}}>
    {!image&&!error&&<p role="status">Preparing page {num}…</p>}
    {image&&<div className="personal-page" style={{width:Math.max(800,Math.min(1140,window.innerWidth-54))*zoom/100,position:"relative",margin:"0 auto",cursor:mode?"crosshair":"default"}}>
      <img alt={"Form page "+num} src={image} draggable={false} style={{display:"block",width:"100%"}} onClick={e=>{
        if(!mode){pick(-1);return}
        const r=e.currentTarget.getBoundingClientRect();
        const box=normalizeFieldGeometry({x:(e.clientX-r.left)*100/r.width,y:(e.clientY-r.top)*100/r.height,width:mode==="Checkbox"?12:140,height:mode==="Checkbox"?12:22});
        setBoxes(old=>[...old,{...box,page:num,answer:"",label:mode}]);pick(boxes.length);tool("");
      }}/>
      {boxes.map((f,i)=>f.page!==num?null:<input key={i} aria-label={f.label+" "+(i+1)} title={f.label}
        type={f.label==="Checkbox"?"checkbox":"text"} checked={f.label==="Checkbox"?!!f.answer:undefined}
        value={f.answer} disabled={busy} onFocus={()=>{if(f.label!=="Checkbox")pick(i)}} onClick={()=>pick(i)} onChange={e=>change(i,f.label==="Checkbox"?(e.target.checked?"Yes":""):e.target.value)}
        style={{left:f.x+"%",top:f.y+"%",width:f.width/6+"%",height:f.height/8+"%",fontSize:Math.max(8,Math.min(18,f.height,f.width*1.6/Math.max(1,f.answer.length)))*zoom/100,fontStyle:f.label==="Signature"?"italic":"normal",outline:selected===i?"2px solid #145cdc":undefined}}/>)}
    </div>}</div>
    <div style={{padding:"6px 12px",background:"white",fontSize:12}}>Download your copy before leaving. No email, send credit or signing certificate. Added text and typed signatures are visible on the PDF.</div>
  </dialog>
}

export default function InteractivePreparePage(){
  const [,params]=useRoute("/prepare/:id");
  return <DocumentPlacementEditor documentId={Number(params?.id)}/>;
}
export function DocumentPlacementEditor({documentId,inStudio=false}:{documentId:number;inStudio?:boolean}) {
  const [, setLocation] = useLocation();
  const detailQuery = trpc.documents.detail.useQuery({ id: documentId || 1 }, { enabled: Number.isFinite(documentId),refetchOnWindowFocus:false });
  const studioSource=!!detailQuery.data?.document.fileKey?.includes("/studio-");
  const studioContent=trpc.studio.detail.useQuery({id:documentId||1},{enabled:studioSource&&detailQuery.data?.document.status==="draft",retry:false,refetchOnWindowFocus:false});
  const unfinished=studioSource&&!!studioContent.data&&remainingTemplateMarkers(studioContent.data.body,studioContent.data.templateFill?.templateId).length>0;
  const utils = trpc.useUtils();
  const pageGeometry=trpc.documents.pageGeometry.useQuery({id:documentId||1},{enabled:Number.isFinite(documentId)&&!!detailQuery.data?.document.fileKey,staleTime:300000,retry:false});
  const layoutQuery=trpc.documents.sealLayout.useQuery({id:documentId||1},{enabled:!!detailQuery.data?.document.fileKey&&detailQuery.data.document.status==="draft",retry:false,refetchOnWindowFocus:false});
  const brandQuery=trpc.brandKit.get.useQuery();
  const brand=layoutQuery.data?.brand??brandQuery.data;
  const sealAvailable=!!brand?.companyName&&!!(brand.sealCenter==="logo"?brand.logo:brand.monogram);
  const [personal,setPersonal]=useState(false);
  const [previewReady,setPreviewReady]=useState(false);
  const [documentPreview,setDocumentPreview]=useState<PreparedPreview|null>(null);
  const previewMutation=trpc.documents.previewLayout.useMutation({onError:e=>toast.error(e.message||"Could not generate preview.")});
  useEffect(()=>()=>{if(documentPreview)URL.revokeObjectURL(documentPreview.url)},[documentPreview]);
  const [fields, setFields] = useState<PlacedField[]>([]);
  const [signers,setSigners]=useState<DraftSigner[]>([{role:""}]);
  const [activeSigner,setActiveSigner]=useState(1);
  const [signingMode,setSigningMode]=useState<"parallel"|"sequential">("parallel");
  const [page, setPage] = useState(1);
  const [fileName, setFileName] = useState("Upload a document.pdf");
  const canvasRef = useRef<HTMLDivElement>(null);

  const pdfPage=useRef<import("pdfjs-dist").PDFPageProxy|null>(null);
  const autoDialog=useRef<HTMLDialogElement>(null);
  const [blanks,setBlanks]=useState<Blank[]>([]);
  const [scanning,setScanning]=useState(false);

  const docRef=useRef<import("pdfjs-dist").PDFDocumentProxy|null>(null);
  const run=useRef(0);
  useEffect(()=>()=>{run.current++},[documentId,detailQuery.data?.document.fileKey]);
  const [images,setImages]=useState<Record<number,string>>({});
  const [reviewPage,setReviewPage]=useState(1);
  const [progress,setProgress]=useState("");
  const [skipped,setSkipped]=useState<number[]>([]);
  const [targetSigner,setTargetSigner]=useState(1);
  const chosen=blanks.filter(b=>b.include);
  const closeScan=()=>{run.current++;autoDialog.current?.close();setBlanks([]);setImages({});setScanning(false)};
  const scanPage=async()=>{
    const doc=docRef.current;
    if(!doc)return toast.error("Wait for the PDF to load.");
    const id=++run.current;
    setTargetSigner(activeSigner);setSelectedField(null);setScanning(true);setSkipped([]);autoDialog.current?.showModal();
    const results:Blank[]=[],previews:Record<number,string>={},failed:number[]=[];
    for(let n=1;n<=doc.numPages;n++){
      if(run.current!==id)return;
      setProgress("Scanning page "+n+" of "+doc.numPages+" · "+results.length+" fields found");
      if(pageGeometry.data?.[n-1]?.sealSupported===false){failed.push(n);continue}
      try{
        const pdf=await doc.getPage(n);
        if(run.current!==id)return;
        const {items,preview}=await inspectForm(pdf,fields.filter(f=>f.page===n));
        if(items.length){results.push(...items);previews[n]=preview}
        if(n!==page)pdf.cleanup();
      }catch{failed.push(n)}
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    if(run.current!==id)return;
    setSkipped(failed);setBlanks(results);setImages(previews);setReviewPage(results[0]?.page??page);setScanning(false);
  };
  const applyScan=()=>{
    const additions:PlacedField[]=chosen.map(({label,include,...geometry})=>({
      ...tools.find(t=>t.label===label)!,...geometry,signerOrder:targetSigner,isRequired:label==="Signature"
    }));
    setFields(old=>[...old,...additions]);setActiveSigner(targetSigner);closeScan();selectPage(additions[0].page);
    toast.success(additions.length+" fields added. Check placement, then save your layout.");
    requestAnimationFrame(()=>canvasRef.current?.querySelectorAll(".fd-assigned-field")[fields.filter(f=>f.page===page&&!isBrand(f.type)).length]?.scrollIntoView({block:"center"}));
  };

  const viewportRef=useRef<HTMLDivElement>(null);
  const [zoom,setZoom]=useState<PrepareZoom>("fit");
  const [focusMode,setFocusMode]=useState(true);
  const [toolsOpen,setToolsOpen]=useState(()=>window.innerWidth>760);
  const [viewportSize,setViewportSize]=useState({width:555,height:720});
  useEffect(()=>{
    const viewport=viewportRef.current;if(!viewport)return;
    // The canvas grows with the PDF. Fit against the window to avoid a resize loop.
    const measure=()=>{
      const height=viewport.clientHeight;
      setViewportSize({width:Math.max(1,viewport.clientWidth-28),height:Math.max(1,height-28)});
    };
    measure();const observer=new ResizeObserver(measure);observer.observe(viewport);
    window.addEventListener("resize",measure);
    return()=>{observer.disconnect();window.removeEventListener("resize",measure);};
  },[documentId,detailQuery.data?.document.status]);

  const activeField = useRef<FieldInteraction | null>(null);
  const [selectedField,setSelectedField]=useState<number|null>(null);
  const navigateAfterSave=useRef(true);
  const [savedLayout,setSavedLayout]=useState("");
  const layoutFingerprint=(items:PlacedField[],roles:DraftSigner[]=signers,mode=signingMode)=>JSON.stringify({roles,mode,fields:items.map(({type,label,page,x,y,width,height,isRequired,signerOrder})=>({type,label,page,x,y,width,height,isRequired,signerOrder}))});
  const uploadMutation = trpc.documents.attachFile.useMutation({ onSuccess: () => { setPage(1); utils.documents.detail.invalidate({ id: documentId }); utils.documents.pageGeometry.invalidate({id:documentId}); utils.documents.sealLayout.invalidate({id:documentId}); toast.success("PDF securely uploaded to this document."); }, onError: () => toast.error("PDF upload failed. Please try a file smaller than 20 MB.") });
  const fieldsMutation = trpc.documents.fields.useMutation({ onSuccess: async () => { await Promise.all([utils.documents.detail.invalidate({ id: documentId }),utils.documents.sealLayout.invalidate({id:documentId}),utils.documents.pageGeometry.invalidate({id:documentId})]); if(navigateAfterSave.current)setLocation(`/send/${documentId}`);else toast.success("Document placements saved."); }, onError: e => toast.error(e.message||"Your prepared fields could not be saved.") });
  const templateMutation = trpc.templates.create.useMutation({ onSuccess: () => toast.success("Document saved as a reusable template.") });

  useEffect(() => {
    if(!detailQuery.data||layoutQuery.isLoading||layoutQuery.isFetching)return;
    setFileName(detailQuery.data.document.title);
    const signing=detailQuery.data.fields.flatMap(field=>{
      const tool=tools.find(candidate=>candidate.type===field.fieldType&&candidate.label===field.label)??tools.find(candidate=>candidate.type===field.fieldType);
      return tool?[{...tool,label:field.label,...normalizeFieldGeometry(field),page:field.page,isRequired:field.isRequired,signerOrder:resolveFieldSigner(field,detailQuery.data!.recipients)}]:[];
    });
    const seals=(layoutQuery.data?.placements??[]).map(p=>({... (p.kind==="logo"?logoTool:sealTool),...p,isRequired:false}));
    const nextSigners=resolveDraftSigners(detailQuery.data.document.draftSigners,detailQuery.data.fields,detailQuery.data.recipients);
    const nextMode=detailQuery.data.document.signingMode;
    setSigners(nextSigners);setSigningMode(nextMode);setActiveSigner(s=>Math.min(s,nextSigners.length));
    setFields([...signing,...seals]);setSavedLayout(layoutFingerprint([...signing,...seals],nextSigners,nextMode));setSelectedField(null);
  },[detailQuery.data,layoutQuery.data,layoutQuery.isLoading,layoutQuery.isFetching]);

  if (!Number.isFinite(documentId)) return <div className="editor-screen"><header className="editor-header"><button className="back-link" onClick={() => setLocation("/documents")}><ArrowLeft size={16} /> Documents</button><div className="editor-title"><strong>Select a draft to prepare</strong></div><div /></header><div className="workflow-empty"><FileText size={24} /><h1>Start with a document draft</h1><p>Create a draft from the Documents page, then upload a PDF and prepare its fields.</p><Button className="flow-button flow-button-dark" onClick={() => setLocation("/documents")}>Go to documents</Button></div></div>;

  const addField = (tool: FieldTool,position?:{x:number;y:number},signer=activeSigner) => {
    if(!canPlace){toast.error("Wait for the PDF to render.");return;}
    if(isBrand(tool.type)&&((tool.type==="seal"?!sealAvailable:!brand?.logo)||!pageSize?.sealSupported||fields.filter(f=>isBrand(f.type)).length>=20)){toast.error("Save your artwork in Brand & Seal Center and use a standard PDF page.");return;}

    const index = fields.length;
    const defaults=tool.type==="seal"?initialSealGeometry(pageSize?.width??612,pageSize?.height??792):{x:30+(index%2)*25,y:47+(index%4)*9,width:tool.type==="signature"||tool.type==="logo"?180:130,height:tool.type==="signature"||tool.type==="logo"?60:35};
    let geometry=normalizeFieldGeometry({...defaults,...position});
    if(!isBrand(tool.type)){
      setActiveSigner(signer);
      const canvas=canvasRef.current?.getBoundingClientRect(), view=viewportRef.current?.getBoundingClientRect();
      if(!position && canvas && view && canvas.width && canvas.height){
        const size=fieldPercentSize(geometry);
        const x=100*((Math.max(canvas.left,view.left)+Math.min(canvas.right,view.right))/2-canvas.left)/canvas.width-size.width/2;
        const y=100*((Math.max(canvas.top,view.top)+Math.min(canvas.bottom,view.bottom))/2-canvas.top)/canvas.height-size.height/2;
        const occupied=fields.filter(f=>f.page===page).map(f=>({...fieldPercentSize(f),x:f.x,y:f.y}));
        for(let i=0;i<80;i++){
          const candidate=normalizeFieldGeometry({...geometry,x,y:y+(i%2?1:-1)*Math.ceil(i/2)*(size.height+1)});
          if(!occupied.some(f=>candidate.x<f.x+f.width && candidate.x+size.width>f.x && candidate.y<f.y+f.height && candidate.y+size.height>f.y)){geometry=candidate;break;}
        }
      }
    }
    setFields(current=>[...current,{...tool,...geometry,page,isRequired:!isBrand(tool.type),signerOrder:isBrand(tool.type)?undefined:Math.max(1,Math.min(signers.length,signer))}]);
    setSelectedField(index);
    requestAnimationFrame(()=>canvasRef.current?.querySelector(".fd-field-selected")?.scrollIntoView({block:"nearest",inline:"nearest"}));
    toast.success(tool.label+" added"+(isBrand(tool.type)?"":" for "+signerLabel(signer,signers))+". Drag to reposition.");
  };
  const startInteraction=(event:PointerEvent<HTMLButtonElement>,index:number,kind:"move"|"resize")=>{
    if(event.button!==0||fieldsMutation.isPending||uploadMutation.isPending)return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const field=fields[index];
    activeField.current={index,pointerId:event.pointerId,kind,clientX:event.clientX,clientY:event.clientY,geometry:{x:field.x,y:field.y,width:field.width,height:field.height}};
    setSelectedField(index);
  };
  const moveActiveField = (event:PointerEvent<HTMLDivElement>) => {
    const interaction=activeField.current;
    if(!interaction||interaction.pointerId!==event.pointerId||!canvasRef.current)return;
    const bounds=canvasRef.current.getBoundingClientRect();
    const dx=(event.clientX-interaction.clientX)/bounds.width;
    const dy=(event.clientY-interaction.clientY)/bounds.height;
    const geometry=interaction.kind==="move"?moveFieldGeometry(interaction.geometry,dx*100,dy*100):resizeFieldGeometry(interaction.geometry,interaction.geometry.width+dx*FIELD_PAGE_WIDTH,interaction.geometry.height+dy*FIELD_PAGE_HEIGHT);
    setFields(current=>current.map((field,index)=>index===interaction.index?{...field,...geometry}:field));
  };
  const finishInteraction=(event:PointerEvent<HTMLDivElement>)=>{if(activeField.current?.pointerId===event.pointerId)activeField.current=null;};
  const selected=selectedField===null?undefined:fields[selectedField];
  const selectedOnPage=selected?.page===page?selected:undefined;
  const pageCount=documentPageCount(detailQuery.data?.document.pageCount);
  const pageSize=pageGeometry.data?.[page-1];
  const pageRatio=pageSize?.width&&pageSize.height?pageSize.width/pageSize.height:600/800;
  const basePageWidth=pageSize?.width??600,basePageHeight=pageSize?.height??800;
  const displayWidth=preparePageWidth(zoom,basePageWidth,basePageHeight,viewportSize.width,viewportSize.height);
  const displayZoom=prepareZoomPercent(displayWidth,basePageWidth);

  const changeSize=(width:number,height:number)=>{
    if(selectedField===null||fieldsMutation.isPending)return;
    setFields(current=>current.map((field,index)=>index===selectedField?{...field,...resizeFieldGeometry(field,width,height)}:field));
  };
  const selectPage=(next:number)=>{
    const target=clampDocumentPage(next,pageCount);
    if(target===page)return;
    setPreviewReady(false);setPage(target);setSelectedField(null);activeField.current=null;
    window.requestAnimationFrame(()=>{
      const viewport=viewportRef.current;
      if(!viewport)return;
      viewport.scrollLeft=0;viewport.scrollTop=0;
      if(viewport.getBoundingClientRect().top<80) viewport.scrollIntoView({block:"start"});
    });
  };
  const uploadFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf") { toast.error("Please upload a PDF document."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const dataBase64 = String(reader.result).split(",")[1];
      if (dataBase64) uploadMutation.mutate({ id: documentId, fileName: file.name, mimeType: "application/pdf", dataBase64 });
    };
    reader.readAsDataURL(file);
    setFileName(file.name);
  };
  const artworkPlacements=()=>fields.filter(f=>isBrand(f.type)).map(({type,page,x,y,width,height})=>({kind:type==="logo"?"logo" as const:"seal" as const,page,x,y,width,height}));
  const openDocumentPreview=async()=>{
    const key=detailQuery.data?.document.fileKey;if(!key)return;
    try{
      const result=await previewMutation.mutateAsync({id:documentId,expectedFileKey:key,sealPlacements:artworkPlacements()});
      const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));
      setDocumentPreview({url:URL.createObjectURL(new Blob([bytes],{type:"application/pdf"})),title:detailQuery.data!.document.title,pageCount:result.pageCount,fields:fields.map(({type,label,page,isRequired,signerOrder})=>({type,label,page,isRequired,signerOrder})),signers:signers.map(s=>({...s})),signingMode});
    }catch{/* mutation displays the error */}
  };
  const savePlacements = (toSend:boolean) => {
    if (!detailQuery.data?.document.fileUrl) { toast.error("Attach a source PDF before continuing to recipients."); return; }
    if(toSend&&unfinished){toast.error("Complete your template details before sending.");return;}
    if(toSend&&!fields.some(f=>!isBrand(f.type))) { toast.error("Add at least one recipient field before continuing."); return; }
    if(layoutQuery.isError||layoutQuery.isFetching){toast.error("Wait for the document layout to load.");return;}
    const missing=missingSignerFields(signers.length,fields.flatMap(f=>isBrand(f.type)?[]:[f.signerOrder??1]));
    if(toSend&&missing.length){toast.error("Add at least one field for "+missing.map(n=>"Signer "+n).join(", ")+" before continuing.");return;}
    navigateAfterSave.current=toSend;
    const signing=fields.flatMap(field=>isBrand(field.type)?[]:[{draftSignerOrder:field.signerOrder??1,fieldType:field.type,label:field.label,isRequired:field.isRequired,page:field.page,x:field.x,y:field.y,width:field.width,height:field.height}]);
    fieldsMutation.mutate({id:documentId,fields:signing,draftSigners:signers,signingMode,expectedFileKey:detailQuery.data.document.fileKey??undefined,sealPlacements:artworkPlacements()});
  };

  const fillRequested=useRef(new URLSearchParams(window.location.search).get("mode")==="fill");
  useEffect(()=>{
    if(fillRequested.current && previewReady && docRef.current && pageSize && detailQuery.data?.document.status==="draft" && !unfinished && (!studioSource||studioContent.data) && layoutQuery.isSuccess && !layoutQuery.isFetching){
      fillRequested.current=false;
      setPersonal(true);
    }
  },[previewReady,pageSize,detailQuery.data,unfinished,studioSource,studioContent.data,layoutQuery.isSuccess,layoutQuery.isFetching]);
  if(detailQuery.data&&detailQuery.data.document.status!=="draft")return <div className="workflow-empty"><h1>Only drafts can be prepared</h1><p>Sent and signed documents are locked.</p><Button onClick={()=>setLocation("/documents/"+documentId)}>View document</Button></div>;
  const saving=fieldsMutation.isPending||uploadMutation.isPending||layoutQuery.isLoading||layoutQuery.isFetching||layoutQuery.isError;
  const ready=!!detailQuery.data?.document.fileKey&&!saving;
  const canPlace=ready&&!unfinished&&(!studioSource||!!studioContent.data)&&!!pageSize&&(previewReady||!pageSize.sealSupported);
  const activeColor=signerColor(activeSigner);
  const recipientFields=fields.filter(field=>!isBrand(field.type));
  const signersMissingFields=missingSignerFields(signers.length,recipientFields.map(field=>field.signerOrder??1));
  const nextSignerNeedingField=signersMissingFields[0];
  const existingSignerCount=Math.max(1,...(detailQuery.data?.recipients??[]).map(r=>r.signingOrder));
  const addSigner=()=>{if(signers.length>=MAX_DRAFT_SIGNERS)return;setSigners(s=>[...s,{role:""}]);setSelectedField(null);setActiveSigner(signers.length+1);};
  const removeSigner=()=>{if(signers.length<=existingSignerCount||fields.some(f=>!isBrand(f.type)&&f.signerOrder===signers.length)){toast.error("Reassign or remove this signer's fields first. Existing recipients must stay.");return;}setSigners(s=>s.slice(0,-1));setActiveSigner(s=>Math.min(s,signers.length-1));};
  const backToStudio=()=>{if(fieldsMutation.isPending)return;if(savedLayout!==layoutFingerprint(fields)){toast.error("Save layout before returning to writing.");return;}setLocation("/studio?draft="+documentId)};
  return <div className={`editor-screen fd-wide-editor ${focusMode?"fd-focus":""} ${toolsOpen?"":"fd-no-tools"} ${inStudio?"fd-studio-placement":""}`}><style>{`
.fd-wide-editor.editor-screen{display:flex!important;flex-direction:column;min-width:0;height:calc(100dvh - 110px);overflow:hidden;background:#e8edf4;container-type:inline-size}
.fd-wide-editor.editor-screen.fd-focus{position:fixed!important;inset:0!important;width:100%!important;max-width:none!important;height:100dvh!important;margin:0!important;z-index:9999;border:0;border-radius:0}
.fd-wide-editor .editor-header{display:flex!important;align-items:center;flex-wrap:wrap;gap:8px;height:auto!important;padding:10px 14px;flex:none;background:white}
.fd-wide-editor .editor-header>div:last-child{display:flex;flex-wrap:wrap;gap:6px;min-width:0}
.fd-wide-editor .editor-title{flex:1;min-width:90px;overflow:hidden}
.fd-wide-editor .editor-body{display:grid!important;grid-template-columns:234px minmax(0,1fr)!important;flex:1;min-height:0!important;overflow:hidden;position:relative}
.fd-wide-editor .field-toolbox{display:block!important;overflow:auto;min-height:0;height:100%;width:100%;background:white;padding:15px}
.fd-wide-editor.fd-no-tools .editor-body{grid-template-columns:minmax(0,1fr)!important}
.fd-wide-editor.fd-no-tools .field-toolbox{display:none!important}
.fd-wide-editor .document-canvas-wrap{display:flex!important;flex-direction:column;align-items:stretch!important;min-height:0!important;min-width:0;padding:0!important;gap:0;overflow:hidden;background:#e5ebf3}
.fd-wide-editor .fd-prepare-zoom,.fd-wide-editor .fd-page-navigation{display:flex!important;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;flex:none;width:100%;max-width:none!important;margin:0!important;border-radius:0;padding:5px;background:white}
.fd-wide-editor .fd-page-navigation button{width:auto;min-height:32px;padding:5px 10px}
.fd-wide-editor .fd-prepare-viewport{flex:1 1 0;min-height:0!important;max-height:none!important;overflow:auto!important;width:100%;max-width:none!important;display:block!important;padding:0!important;overscroll-behavior:contain}
.fd-wide-editor .fd-prepare-page-stage{display:block!important;box-sizing:border-box;width:max-content!important;min-width:100%;padding:12px!important}
.fd-wide-editor .fd-sized-page{margin:0 auto!important;max-width:none!important;box-shadow:0 3px 14px #23395926}
.fd-wide-editor .fd-compact-blank{min-height:0!important;min-width:0!important}
.fd-wide-editor .fd-compact-blank .fd-field-drag{min-height:0!important;min-width:0!important;padding:0!important;overflow:hidden;font-size:9px}
.fd-wide-editor .fd-compact-blank:not(.fd-field-selected) .fd-field-resize{display:none}
.fd-wide-editor .fd-field-size-placeholder{display:none!important}
.fd-wide-editor .fd-field-size-panel{max-height:25dvh;overflow:auto;margin:0 auto;flex:none;width:100%;max-width:none}
@container(max-width:850px){
.fd-wide-editor .editor-body{grid-template-columns:minmax(0,1fr)!important}
.fd-wide-editor .field-toolbox{position:absolute;inset:0 auto 0 0;z-index:20;width:min(280px,90%);box-shadow:6px 0 20px #1233}
.fd-wide-editor .editor-header>div:last-child{flex-wrap:nowrap;overflow:auto;width:100%;padding:2px}
.fd-wide-editor .editor-header>div:last-child button{flex:none;font-size:12px}
.fd-wide-editor .editor-header{padding:6px}
.fd-wide-editor .fd-prepare-zoom button{font-size:11px;padding:5px}
.fd-wide-editor .fd-page-navigation{font-size:11px;gap:3px}
}
`}</style><header className="editor-header"><button className="back-link" onClick={()=>inStudio?backToStudio():setLocation("/documents")}><ArrowLeft size={16} /> {inStudio?"Back to writing":"Documents"}</button><div className="editor-title"><strong>{fileName}</strong><span>{detailQuery.data?.document.fileUrl ? "PDF preview · save your layout before sending" : "Attach a PDF to unlock recipient routing"}</span></div><div><Button style={{background:"#087764",color:"white"}} disabled={!canPlace||!previewReady||!docRef.current} onClick={()=>setPersonal(true)}>Fill it myself</Button><Button variant="outline" onClick={()=>setFocusMode(v=>!v)}>{focusMode?"Show workspace":"Full screen"}</Button>{!inStudio&&(!detailQuery.data?.document.fileKey||detailQuery.data.document.fileKey.includes("/studio-"))&&<Button variant="outline" onClick={()=>setLocation("/studio?draft="+documentId)}>Edit in Studio</Button>}<Button variant="outline" onClick={() => templateMutation.mutate({ name: detailQuery.data?.document.title ?? "Flowdocs template", sourceDocumentId: documentId })}>Save as template</Button><Button variant="outline" disabled={!ready||previewMutation.isPending} onClick={()=>void openDocumentPreview()}><Eye size={16}/> {previewMutation.isPending?"Rendering preview…":"Preview document"}</Button><Button variant="outline" disabled={!ready} onClick={()=>savePlacements(false)}>Save layout</Button><Button className="flow-button flow-button-dark" disabled={!ready||unfinished||!!nextSignerNeedingField&&!canPlace} title={!recipientFields.length?"Add at least one signing field to continue to Step 4.":undefined} onClick={()=>nextSignerNeedingField?addField(tools[0],undefined,nextSignerNeedingField):savePlacements(true)}>{nextSignerNeedingField?"Add signature · "+signerLabel(nextSignerNeedingField,signers):"Review & send"} <ArrowRight size={16} /></Button></div></header>{unfinished&&<div className="fd-template-unfinished-notice"><strong>Complete your document information first.</strong> This draft still has template placeholders. <button onClick={()=>backToStudio()}>Back to writing</button></div>}<div className="editor-body"><aside className="field-toolbox"><div className="fd-signer-panel"><div className="fd-signer-heading"><strong>Document signers</strong><span>{signers.length}</span></div><p>Choose a signer, then click Signature or drag it onto the PDF.</p>
    <div className="fd-signer-list" role="group" aria-label="Choose active signer">{signers.map((signer,i)=><button type="button" key={i} aria-pressed={activeSigner===i+1} disabled={!ready} onClick={()=>{setSelectedField(null);setActiveSigner(i+1)}} style={{"--signer-color":signerColor(i+1)} as React.CSSProperties}><span className="fd-signer-avatar">{i+1}</span><span className="fd-signer-name"><strong>Signer {i+1}</strong><small>{signer.role||detailQuery.data?.recipients.find(r=>r.signingOrder===i+1)?.name||"Assign name later"}</small></span>{activeSigner===i+1&&<span className="fd-signer-active">✓</span>}</button>)}</div>
    <label className="fd-signer-role">Role (optional)<input maxLength={60} aria-label="Active signer role" value={signers[activeSigner-1]?.role??""} placeholder="e.g. Client, witness" disabled={!ready} onChange={e=>setSigners(list=>list.map((r,i)=>i===activeSigner-1?{role:e.target.value}:r))}/></label>
    <div className="fd-signer-actions"><button disabled={!ready||signers.length>=MAX_DRAFT_SIGNERS} onClick={addSigner}><Plus size={14}/> Add signer</button>{signers.length>1&&<button disabled={!ready} onClick={removeSigner} title="Remove last signer if unassigned"><Trash2 size={13}/> Last</button>}</div>
    <label className="fd-signer-role">Signing order<select aria-label="Signing order" value={signingMode} disabled={!ready} onChange={e=>setSigningMode(e.target.value as "parallel"|"sequential")}><option value="parallel">All at once</option><option value="sequential">In numerical order</option></select></label><p>Plan limits apply when sending.</p></div>
    <p className="eyebrow">ADD FIELDS</p><div className="fd-active-signer" style={{"--signer-color":activeColor} as React.CSSProperties}> <span className="fd-signer-avatar">{activeSigner}</span> {signerLabel(activeSigner,signers)}</div>{tools.map(tool => <button key={tool.label} className="fd-signer-tool" style={{"--signer-color":activeColor} as React.CSSProperties} disabled={!canPlace} draggable={canPlace} onDragStart={e=>{e.dataTransfer.setData("application/x-flowdocs-signer",String(activeSigner));e.dataTransfer.setData("application/x-flowdocs-field",tool.label);e.dataTransfer.effectAllowed="copy"}} onClick={() => addField(tool)}><tool.icon size={17} /><span>{tool.label}</span><Plus size={14} /></button>)}<p className="eyebrow fd-seal-tool-heading">COMPANY BRANDING</p><button type="button" className="fd-company-seal-tool" draggable={ready&&sealAvailable&&!!pageSize?.sealSupported&&previewReady} disabled={!ready||!sealAvailable||!pageSize?.sealSupported||!previewReady} onDragStart={e=>{e.dataTransfer.setData("application/x-flowdocs-seal","seal");e.dataTransfer.effectAllowed="copy"}} onClick={()=>addField(sealTool)}><Stamp size={17}/><span>Company seal</span><Plus size={14}/></button><p className="fd-prepare-brand-note">Drag or click to place decorative artwork. No recipient assignment required.</p><button type="button" className="fd-company-seal-tool" draggable={canPlace&&!!brand?.logo&&!!pageSize?.sealSupported} disabled={!canPlace||!brand?.logo||!pageSize?.sealSupported} onDragStart={e=>{e.dataTransfer.setData("application/x-flowdocs-field",logoTool.label);e.dataTransfer.effectAllowed="copy"}} onClick={()=>addField(logoTool)}><ImageIcon size={17}/><span>Company logo</span><Plus size={14}/></button>{(!sealAvailable||!brand?.logo)&&<button onClick={()=>{if(inStudio&&savedLayout!==layoutFingerprint(fields)){toast.error("Save layout before opening Brand & Seal Center.");return;}setLocation("/settings/branding")}}><Stamp size={16}/> Manage logo & seal</button>}{pageSize&&!pageSize.sealSupported&&<p className="fd-prepare-brand-note">Rotated or cropped pages cannot accept seals yet.</p>}{!inStudio&&<label className="upload-replace"><Upload size={15} /> {uploadMutation.isPending ? "Uploading…" : "Attach or replace PDF"}<input type="file" accept="application/pdf" onChange={uploadFile} /></label>}</aside><main className="document-canvas-wrap"><div className="fd-prepare-zoom" role="group" aria-label="Document zoom"><button type="button" title="Find blank lines and boxes on all pages" style={{background:"#145ddd",color:"white",borderRadius:7,padding:"7px 12px"}} disabled={!canPlace||!previewReady||scanning||!pageSize?.sealSupported} onClick={scanPage}><Scan size={16}/> AutoFill</button>
<dialog ref={autoDialog} aria-label="AutoFill review" onCancel={closeScan} style={{position:"fixed",margin:"auto",width:"min(940px,95vw)",maxHeight:"92dvh",border:0,borderRadius:16,padding:18,background:"white",color:"#132947",boxShadow:"0 20px 90px #10234966"}}>
<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
<strong style={{fontSize:18}}>AutoFill · {pageCount} pages</strong>
<button type="button" onClick={closeScan}>Cancel</button></div>
{skipped.length>0&&<p role="alert">Couldn’t scan pages {skipped.join(", ")}. Check these manually.</p>}
{scanning?<p role="status">{progress}</p>:!blanks.length?<p role="status" style={{paddingBlock:20}}>No new blanks found. Drag fields onto the PDF to add any missed spaces.</p>:<>
<p style={{marginBlock:10}}><label>Review <select value={reviewPage} onChange={e=>setReviewPage(Number(e.target.value))}>{Object.keys(images).map(n=><option key={n} value={n}>Page {n} · {blanks.filter(b=>b.page===Number(n)).length} fields</option>)}</select></label> · {chosen.length} selected across all pages.  Change a field type or uncheck it to skip it. You can move and resize fields after adding them.</p>
<div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
<div style={{flex:"2 1 320px",overflow:"auto",maxHeight:"56dvh",background:"#eff3fa"}}><div style={{position:"relative"}}>
<img alt="PDF page with numbered field suggestions" src={images[reviewPage]} style={{display:"block",width:"100%"}}/>
{blanks.map((b,i)=>b.page!==reviewPage?null:<button type="button" key={i} aria-label={"Include field "+(i+1)} aria-pressed={b.include} onClick={()=>setBlanks(old=>old.map((v,j)=>j===i?{...v,include:!v.include}:v))} style={{position:"absolute",left:b.x+"%",top:b.y+"%",width:b.width/6+"%",height:b.height/8+"%",minHeight:0,padding:0,border:"1px solid "+(b.include?"#1658ce":"#8292aa"),background:b.include?"#468dff40":"transparent",color:"#102e69",fontSize:11}}>{i+1}</button>)}
</div></div>
<div style={{flex:"1 1 230px",maxHeight:"52dvh",overflow:"auto",textAlign:"left"}}>
<label>Assign to <select value={targetSigner} onChange={e=>setTargetSigner(Number(e.target.value))}>{signers.map((_,i)=><option key={i} value={i+1}>{signerLabel(i+1,signers)}</option>)}</select></label>
{blanks.map((b,i)=>b.page!==reviewPage?null:<div key={i} style={{display:"flex",alignItems:"center",gap:8,padding:"9px 0",borderBottom:"1px solid #dde4ef"}}>
<label><input type="checkbox" checked={b.include} onChange={()=>setBlanks(old=>old.map((v,j)=>j===i?{...v,include:!v.include}:v))}/> {i+1}</label>
<select aria-label={"Field type "+(i+1)} disabled={!b.include} value={b.label} onChange={e=>setBlanks(old=>old.map((v,j)=>j===i?{...v,label:e.target.value}:v))}>{tools.map(t=><option key={t.label}>{t.label}</option>)}</select></div>)}
</div></div>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginTop:12,flexWrap:"wrap"}}>
<small>Only signatures are required by default. Adjust individual fields after adding.</small>
<button type="button" style={{background:"#145ddd",color:"white",padding:"10px 16px",borderRadius:8}} disabled={!chosen.length||!canPlace} onClick={applyScan}>Add {chosen.length} {chosen.length===1?"field":"fields"} across document</button></div></>}
</dialog><button aria-expanded={toolsOpen} onClick={()=>setToolsOpen(v=>!v)}>{toolsOpen?"Hide tools":"Show tools"}</button>
      <button title="Zoom out" aria-label="Zoom out" disabled={displayZoom<=PREPARE_MIN_ZOOM} onClick={()=>setZoom(stepPrepareZoom(displayZoom,-1))}><ZoomOut size={17}/></button>
      <span className="fd-prepare-zoom-value" aria-live="polite">{displayZoom}%</span>
      <button title="Zoom in" aria-label="Zoom in" disabled={displayZoom>=PREPARE_MAX_ZOOM} onClick={()=>setZoom(stepPrepareZoom(displayZoom,1))}><ZoomIn size={17}/></button>
      <span className="fd-prepare-zoom-divider"/>
      <button aria-pressed={zoom==="page"} title="Fit entire page" onClick={()=>setZoom("page")}><Scan size={16}/> Fit page</button>
      <button aria-pressed={zoom==="fit"} title="Fit document width" onClick={()=>setZoom("fit")}><Maximize2 size={16}/> Fit width</button>
      <button aria-pressed={zoom===100} title="Actual size" onClick={()=>setZoom(100)}>100%</button>
    </div>
  {selectedOnPage?<section className="fd-field-size-panel" aria-label="Selected field size">
    <div className="fd-field-size-title"><Maximize2 size={17}/><div><strong>{selectedOnPage.label} size</strong><small>{selectedOnPage.type==="seal"?"Seal stays proportional within the selected area.":"These dimensions determine the space on the PDF."}</small></div></div>
    {<button className="fd-remove-seal" onClick={()=>{setFields(f=>f.filter((_,i)=>i!==selectedField));setSelectedField(null)}}><Trash2 size={15}/> Remove element</button>}{!isBrand(selectedOnPage.type)&&<label className="fd-field-assignment">Assigned to <select aria-label="Selected field signer" value={selectedOnPage.signerOrder??1} disabled={!ready} onChange={e=>setFields(list=>list.map((f,i)=>i===selectedField?{...f,signerOrder:Number(e.target.value)}:f))}>{signers.map((_,i)=><option key={i} value={i+1}>{signerLabel(i+1,signers)}</option>)}</select></label>}{!isBrand(selectedOnPage.type)&&selectedOnPage.type!=="signature"&&<label className="fd-studio-required"><input type="checkbox" checked={selectedOnPage.isRequired} onChange={e=>setFields(f=>f.map((item,i)=>i===selectedField?{...item,isRequired:e.target.checked}:item))}/> Required for recipient</label>}<div className="fd-field-size-presets" role="group" aria-label="Field size presets">{(selectedOnPage.type==="seal"?[70,120,180].map((width,i)=>({label:["Small","Medium","Large"][i],width,height:Math.round(width*pageRatio*800/600)})):[{label:"Small",width:100,height:30},{label:"Medium",width:180,height:60},{label:"Large",width:250,height:90}]).map(preset=><button key={preset.label} type="button" aria-pressed={selectedOnPage.width===preset.width&&selectedOnPage.height===preset.height} onClick={()=>changeSize(preset.width,preset.height)}>{preset.label}</button>)}</div>
    <div className="fd-field-size-sliders"><label>Width <strong>{Math.round(fieldPercentSize(selectedOnPage).width)}% of page</strong><input type="range" aria-label="Field width" min={MIN_FIELD_WIDTH} max={Math.floor(FIELD_PAGE_WIDTH*(100-selectedOnPage.x)/100)} value={selectedOnPage.width} onChange={e=>changeSize(Number(e.target.value),selectedOnPage.height)}/></label><label>Height <strong>{Math.round(fieldPercentSize(selectedOnPage).height)}% of page</strong><input type="range" aria-label="Field height" min={MIN_FIELD_HEIGHT} max={Math.floor(FIELD_PAGE_HEIGHT*(100-selectedOnPage.y)/100)} value={selectedOnPage.height} onChange={e=>changeSize(selectedOnPage.width,Number(e.target.value))}/></label></div>
  </section>:<section className="fd-field-size-panel fd-field-size-placeholder"><div className="fd-field-size-title"><Maximize2 size={17}/><div><strong>Field sizing</strong><small>Add or select a field to adjust its size.</small></div></div></section>}
  <div ref={viewportRef} className="fd-prepare-viewport" aria-label="Scrollable document canvas"><div className="fd-prepare-page-stage"><div ref={canvasRef} className="prepared-document interactive-document fd-sized-page" style={{aspectRatio:pageRatio,height:"auto",width:displayWidth}} onDragOver={e=>{if(e.dataTransfer.types.includes("application/x-flowdocs-seal")||e.dataTransfer.types.includes("application/x-flowdocs-field")){e.preventDefault();e.dataTransfer.dropEffect="copy"}}} onDrop={e=>{const label=e.dataTransfer.getData("application/x-flowdocs-field");const tool=e.dataTransfer.getData("application/x-flowdocs-seal")==="seal"?sealTool:[...tools,logoTool].find(t=>t.label===label);if(tool){e.preventDefault();const bounds=e.currentTarget.getBoundingClientRect();addField(tool,{x:(e.clientX-bounds.left)/bounds.width*100,y:(e.clientY-bounds.top)/bounds.height*100},Number(e.dataTransfer.getData("application/x-flowdocs-signer"))||activeSigner)}}} onPointerMove={moveActiveField} onPointerUp={finishInteraction} onPointerCancel={finishInteraction} onLostPointerCapture={finishInteraction}>{detailQuery.data?.document.fileUrl ? pageSize&&!pageSize.sealSupported?<iframe className="pdf-canvas-preview" src={detailQuery.data.document.fileUrl+"#page="+page+"&view=Fit&toolbar=0&navpanes=0&scrollbar=0"} title="Uploaded PDF preview"/>:<Suspense fallback={<div>Loading PDF preview…</div>}><PreparePdfCanvas docRef={docRef} pageRef={pdfPage} key={detailQuery.data.document.fileKey} url={`/api/documents/${documentId}/pdf?version=prepare&revision=${encodeURIComponent(detailQuery.data.document.fileKey??"")}`} page={page} displayWidth={displayWidth} onReady={setPreviewReady}/></Suspense> : <div className="prepared-placeholder"><div className="prepared-doc-header"><span>FLOWDOCS / PREPARED</span><span>Secure draft</span></div><h1>{detailQuery.data?.document.title ?? "Your agreement"}</h1><p>Attach a PDF from the field panel, then drag the fields recipients must complete onto the document.</p><div className="prepared-copy"><i /><i /><i /><i /><i /></div><div className="prepared-section"><strong>Signature fields</strong><p>Fields remain positioned exactly where you place them.</p></div></div>}{fields.map((field,index)=>field.page===page&&<div className={`placed-field ${field.height<16||field.width<30?"fd-compact-blank":""} placed-field-${field.type} fd-resizable-field ${!isBrand(field.type)?"fd-assigned-field":""} ${selectedField===index?"fd-field-selected":""}`} key={`${field.type}-${index}`} style={{top:`${field.y}%`,left:`${field.x}%`,width:`${fieldPercentSize(field).width}%`,height:`${fieldPercentSize(field).height}%`,...(!isBrand(field.type)?{"--signer-color":signerColor(field.signerOrder??1)}:{})} as React.CSSProperties}>
    <button type="button" className="fd-field-drag" aria-label={`Move ${field.label} field ${index+1}${isBrand(field.type)?"":" — "+signerLabel(field.signerOrder??1,signers)}`} onFocus={()=>setSelectedField(index)} onPointerDown={event=>startInteraction(event,index,"move")} onKeyDown={event=>{const moves:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};const delta=moves[event.key];if(delta){event.preventDefault();setFields(current=>current.map((item,i)=>i===index?{...item,...moveFieldGeometry(item,delta[0],delta[1])}:item));}}}>{field.type==="seal"&&brand?<div className="fd-placed-seal-art"><Seal kit={brand}/></div>:field.type==="logo"&&brand?.logo?<img className="fd-placed-logo-art" src={brand.logo} alt="Company logo"/>:<><span className="fd-field-signer-number">{field.signerOrder??1}</span><field.icon size={14}/><span>{field.label}</span></>}</button>
    <button type="button" className="fd-field-resize" aria-label={`Resize ${field.label} field ${index+1}`} title="Drag to resize; arrow keys also adjust size" onFocus={()=>setSelectedField(index)} onPointerDown={event=>startInteraction(event,index,"resize")} onKeyDown={event=>{const moves:Record<string,[number,number]>={ArrowLeft:[-6,0],ArrowRight:[6,0],ArrowUp:[0,-8],ArrowDown:[0,8]};const delta=moves[event.key];if(delta){event.preventDefault();setFields(current=>current.map((item,i)=>i===index?{...item,...resizeFieldGeometry(item,item.width+delta[0],item.height+delta[1])}:item));}}}><Maximize2 size={12}/></button>
  </div>)}</div></div></div>{pageCount>1&&<nav className="fd-page-navigation" aria-label="Document page navigation"><button type="button" disabled={page<=1} onClick={()=>selectPage(adjacentDocumentPage(page,-1,pageCount))}><ArrowLeft size={16}/> Previous page</button><label><span>Page</span><select aria-label="Go directly to document page" value={page} onChange={e=>selectPage(Number(e.target.value))}>{Array.from({length:pageCount},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select><strong>of {pageCount}</strong></label><button type="button" disabled={page>=pageCount} onClick={()=>selectPage(adjacentDocumentPage(page,1,pageCount))}>{page>=pageCount?"Last page":"Next page"}<ArrowRight size={16}/></button></nav>}</main></div>{personal&&docRef.current&&<FillMyself doc={docRef.current} fields={fields} title={fileName} close={()=>setPersonal(false)}/>}{documentPreview&&<PreparedDocumentPreview preview={documentPreview} onClose={()=>setDocumentPreview(null)}/>}</div>;
}
