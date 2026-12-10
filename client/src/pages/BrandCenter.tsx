import { useEffect,useRef,useState } from "react";
import { ArrowLeft, Building2, ImagePlus, Palette, Save, Stamp, Trash2, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { brandColors, defaultBrandKit, brandKitSchema, type BrandKit } from "../../../shared/brandKit";
import { toast } from "sonner";
import "./brand-center.css";

function Seal({kit}:{kit:BrandKit}){
  const color=brandColors[kit.color];
  return <div className={"fd-brand-seal "+kit.style} style={{color,borderColor:color}} aria-label="Decorative company seal preview">
    <div className="fd-brand-seal-inner" style={{borderColor:color}}>
      <span>COMPANY MARK</span><b>{kit.monogram.toUpperCase()||"CO"}</b><strong>{kit.companyName||"Your company"}</strong>
    </div>
  </div>
}
export default function BrandCenter(){
  const query=trpc.brandKit.get.useQuery();
  const utils=trpc.useUtils();
  const [kit,setKit]=useState<BrandKit>(defaultBrandKit);
  const [initialized,setInitialized]=useState(false);
  const file=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(!initialized&&query.data){setKit(query.data);setInitialized(true)}},[query.data,initialized]);
  const save=trpc.brandKit.save.useMutation({onSuccess:value=>{utils.brandKit.get.setData(undefined,value);setKit(value);toast.success("Your brand kit is saved.")},onError:e=>toast.error(e.message)});
  const change=<K extends keyof BrandKit,>(key:K,value:BrandKit[K])=>setKit(k=>({...k,[key]:value}));
  const upload=async(f:File)=>{
    try{
      if(!["image/png","image/jpeg"].includes(f.type)||f.size>512000)throw Error("Choose a PNG or JPG under 500 KB.");
      const bitmap=await createImageBitmap(f);const valid=bitmap.width<=1600&&bitmap.height<=1600;bitmap.close();
      if(!valid)throw Error("Logo dimensions must not exceed 1600 × 1600 pixels.");
      const reader=new FileReader();reader.onload=()=>{if(typeof reader.result==="string")setKit(k=>({...k,logo:String(reader.result),showLogo:true}))};reader.onerror=()=>toast.error("Could not read this image.");reader.readAsDataURL(f);
    }catch(e){toast.error(e instanceof Error?e.message:"Unable to read logo.")}finally{if(file.current)file.current.value=""}
  };
  const dirty=JSON.stringify(kit)!==JSON.stringify(query.data);
  const submit=()=>{
    const parsed=brandKitSchema.safeParse(kit);
    if(!parsed.success){toast.error(parsed.error.issues[0]?.message??"Check your branding information.");return}
    save.mutate(parsed.data)
  };
  return <div className="fd-brand-center">
    <Link href="/settings" className="back-link"><ArrowLeft size={16}/> Back to settings</Link>
    <header className="fd-brand-hero"><div><small>WORKSPACE BRANDING</small><h1>Brand & Seal Design Center</h1><p>Make every proposal and agreement unmistakably yours.</p></div><Stamp size={48}/></header>
    {!initialized?<section className="fd-brand-card">{query.isError?<button onClick={()=>void query.refetch()}>Try again</button>:<p>Loading your brand kit…</p>}</section>:
    <div className="fd-brand-grid"><div className="fd-brand-stack">
      <section className="fd-brand-card"><h2><Building2 size={20}/> Company logo</h2><p>Upload your own business logo. Transparent PNG works best.</p>
        <div className="fd-brand-upload">{kit.logo?<img src={kit.logo} alt="Your company logo"/>:<ImagePlus size={38}/>}<div><strong>{kit.logo?"Logo ready":"Upload a logo"}</strong><small>PNG or JPG · 500 KB max · 1600 × 1600 px</small></div><button onClick={()=>file.current?.click()}>{kit.logo?"Replace":"Choose file"}</button></div>
        <input ref={file} type="file" accept="image/png,image/jpeg" hidden onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f)}}/>
        {kit.logo&&<button className="fd-brand-remove" onClick={()=>setKit(k=>({...k,logo:null,showLogo:false}))}><Trash2 size={15}/> Remove logo</button>}
        <label className="fd-brand-toggle"><input type="checkbox" checked={kit.showLogo} disabled={!kit.logo} onChange={e=>change("showLogo",e.target.checked)}/> Include logo in new generated PDFs</label>
      </section>
      <section className="fd-brand-card"><h2><Stamp size={20}/> Design your company seal</h2><p>Make an original decorative mark using your company name, initials, shape and ink color.</p>
        <label>Company name<input value={kit.companyName} maxLength={60} onChange={e=>change("companyName",e.target.value)} placeholder="Your company name"/></label>
        <label>Monogram or initials<input value={kit.monogram} maxLength={4} onChange={e=>change("monogram",e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))} placeholder="CO"/></label>
        <div className="fd-brand-label">Shape</div><div className="fd-brand-options">{(["round","square"] as const).map(shape=><button key={shape} aria-pressed={kit.style===shape} onClick={()=>change("style",shape)}><span className={"fd-brand-shape "+shape}/>{shape==="round"?"Round classic":"Square modern"}</button>)}</div>
        <div className="fd-brand-label"><Palette size={15}/> Ink color</div><div className="fd-brand-colors">{Object.entries(brandColors).map(([key,value])=><button key={key} title={key} aria-label={key+" ink"} aria-pressed={kit.color===key} style={{background:value}} onClick={()=>change("color",key as BrandKit["color"])}/>)}</div>
        <label className="fd-brand-toggle"><input type="checkbox" checked={kit.showSeal} onChange={e=>change("showSeal",e.target.checked)}/> Include decorative seal in new generated PDFs</label>
      </section>
    </div><aside className="fd-brand-stack">
      <section className="fd-brand-card fd-brand-preview"><h2>Live seal preview</h2><div className="fd-brand-stage"><Seal kit={kit}/></div><p>This is a visual company mark, not a verified identity, notarial seal or electronic signature.</p></section>
      <section className="fd-brand-card"><h2>Document branding preview</h2><div className="fd-brand-paper"><div className="fd-brand-paper-head"><small>PROPOSAL</small>{kit.showLogo&&kit.logo&&<img src={kit.logo} alt="Logo on document"/>}</div><h3>Service proposal</h3><hr/><b>Prepared for</b><span className="fd-brand-placeholder"/><b>Scope of work</b><span className="fd-brand-placeholder"/><span className="fd-brand-placeholder short"/>{kit.showSeal&&<div className="fd-brand-paper-seal"><Seal kit={kit}/><small>Company branding</small></div>}</div><p>Saved branding applies to newly generated Studio and FlowDocs Pay PDFs. Previously signed or uploaded PDFs do not change.</p><button className="fd-brand-save" disabled={save.isPending||!dirty} onClick={submit}><Save size={17}/>{save.isPending?"Saving…":"Save brand kit"}</button><div className="fd-brand-safe"><ShieldCheck size={16}/> Private workspace branding</div><Link href="/studio">Open Document Studio</Link></section>
    </aside></div>}
  </div>
}
