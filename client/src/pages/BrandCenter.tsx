import { useEffect,useRef,useState } from "react";
import { ArrowLeft, Building2, ImagePlus, Palette, Save, Stamp, Trash2, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { brandColors, brandBorders, brandStyles, curvedLetters, sealBorders, sealPath, sealYear, straightSealName, sealUsesCurvedText, sealSupportsCurvedText, defaultBrandKit, brandKitSchema, type BrandKit } from "../../../shared/brandKit";
import { toast } from "sonner";
import "./brand-center.css";

export function Seal({kit}:{kit:BrandKit}){
  const color=brandColors[kit.color],name=kit.companyName||"Your company";
  const curved=sealUsesCurvedText(kit);
  const lines=straightSealName(name),nameSize=Math.min(11,34/Math.max(lines.length,1));
  const letters=curved?[...curvedLetters(name),...curvedLetters(sealYear(kit),true)]:[];
  const size=Math.min(kit.style==="stamp"?43:35,88/Math.max((kit.monogram||"CO").length*.75,1));
  return <svg viewBox="0 0 200 200" className="fd-seal-art" role="img" aria-label="Decorative company seal preview" style={{color}}>
    {sealBorders(kit).map((line,i)=><path key={i} d={sealPath(line)} fill="none" stroke="currentColor" strokeWidth={line.width}/>)}
    {curved?letters.map((g,i)=><text key={i} x={g.x} y={g.y} transform={`rotate(${g.rotation} ${g.x} ${g.y})`} fontSize={g.size} fontWeight="700" textAnchor="middle" fill="currentColor">{g.char}</text>):<>
      {lines.map((line,i)=><text key={i} x="100" y={34+i*(nameSize+1)} fontSize={Math.min(nameSize,120/Math.max(line.length*.75,1))} fontWeight="700" textAnchor="middle" fill="currentColor">{line}</text>)}
      <text x="100" y="166" fontSize="10" fontWeight="700" textAnchor="middle" fill="currentColor">{sealYear(kit)}</text>
    </>}
    {kit.sealCenter==="logo"&&kit.logo?<image href={kit.logo} x="65" y="69" width="70" height="62" preserveAspectRatio="xMidYMid meet"/>:<text x="100" y={100+size*.34} fontSize={size} fontWeight="700" fontFamily={kit.style==="stamp"?"Arial, sans-serif":"Georgia, serif"} fill="currentColor" textAnchor="middle">{kit.monogram.toUpperCase()||"CO"}</text>}
    {kit.establishedYear&&<text x="100" y="137" fontSize="7" fontWeight="700" textAnchor="middle" fill="currentColor">COMPANY MARK</text>}
  </svg>
}
const styleLabels={round:"Classic round",square:"Modern square",stamp:"East Asian–inspired stamp"};
const borderLabels={double:"Double ring",single:"Single line",braided:"Braided rope",scalloped:"Scalloped"};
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
        {kit.logo&&<button className="fd-brand-remove" onClick={()=>setKit(k=>({...k,logo:null,showLogo:false,sealCenter:"monogram"}))}><Trash2 size={15}/> Remove logo</button>}
        <label className="fd-brand-toggle"><input type="checkbox" checked={kit.showLogo} disabled={!kit.logo} onChange={e=>change("showLogo",e.target.checked)}/> Include logo in new generated PDFs</label>
      </section>
      <section className="fd-brand-card"><h2><Stamp size={20}/> Design your company seal</h2><p>Make an original decorative mark using your company name, initials, shape and ink color.</p>
        <label>Company name<input value={kit.companyName} maxLength={60} onChange={e=>change("companyName",e.target.value)} placeholder="Your company name"/></label>
        <label>Established year <input value={kit.establishedYear} inputMode="numeric" maxLength={4} onChange={e=>change("establishedYear",e.target.value.replace(/[^0-9]/g,""))} placeholder="e.g. 2026 (optional)"/></label>
        <div className="fd-brand-label">Center design</div><div className="fd-brand-options"><button aria-pressed={kit.sealCenter==="monogram"} onClick={()=>change("sealCenter","monogram")}>Monogram</button><button disabled={!kit.logo} aria-pressed={kit.sealCenter==="logo"} onClick={()=>change("sealCenter","logo")}>Company logo</button></div>{!kit.logo&&<small>Upload a company logo above to use it in the center.</small>}
        {kit.sealCenter==="monogram"&&<label>Monogram or initials<input value={kit.monogram} maxLength={4} onChange={e=>change("monogram",e.target.value.toUpperCase().replace(new RegExp("[^\\p{L}\\p{N}\\p{M}]","gu"),""))} placeholder="CO"/></label>}
        <div className="fd-brand-label">Seal style</div><div className="fd-brand-options fd-seal-style-options">{brandStyles.map(style=><button key={style} aria-pressed={kit.style===style} onClick={()=>setKit(k=>({...k,style,...(style==="stamp"?{color:"red" as const,curvedText:false}:style==="round"?{curvedText:true}:{curvedText:false})}))}><Seal kit={{...kit,style,curvedText:style==="round",color:style==="stamp"?"red":kit.color}}/><span>{styleLabels[style]}</span></button>)}</div>
        {kit.style==="round"&&<><label className="fd-brand-toggle"><input type="checkbox" checked={sealUsesCurvedText(kit)} disabled={!sealSupportsCurvedText(kit.companyName)} onChange={e=>change("curvedText",e.target.checked)}/> Curved circular lettering</label>{!sealSupportsCurvedText(kit.companyName)&&<small>Arabic and Hebrew company names use connected, straight lettering so they remain readable.</small>}</>}
        <div className="fd-brand-label">Border design</div><div className="fd-brand-options fd-seal-border-options">{brandBorders.map(border=><button key={border} aria-pressed={kit.border===border} onClick={()=>change("border",border)}><svg viewBox="0 0 200 200" className="fd-seal-border-icon" aria-hidden="true">{sealBorders({style:kit.style,border}).map((line,i)=><path key={i} d={sealPath(line)} fill="none" stroke="currentColor" strokeWidth={line.width*1.6}/>)}</svg>{borderLabels[border]}</button>)}</div>
        <div className="fd-brand-label"><Palette size={15}/> Ink color</div><div className="fd-brand-colors">{Object.entries(brandColors).map(([key,value])=><button key={key} title={key} aria-label={key+" ink"} aria-pressed={kit.color===key} style={{background:value}} onClick={()=>change("color",key as BrandKit["color"])}/>)}</div>
        <label className="fd-brand-toggle"><input type="checkbox" checked={kit.showSeal} onChange={e=>change("showSeal",e.target.checked)}/> Include decorative seal in new generated PDFs</label>
      </section>
    </div><aside className="fd-brand-stack">
      <section className="fd-brand-card fd-brand-preview"><h2>Live seal preview</h2><div className="fd-brand-stage"><Seal kit={kit}/></div><p>This is a visual company mark, not a verified identity, notarial seal or electronic signature.</p></section>
      <section className="fd-brand-card"><h2>Document branding preview</h2><div className="fd-brand-paper"><div className="fd-brand-paper-head"><small>PROPOSAL</small>{kit.showLogo&&kit.logo&&<img src={kit.logo} alt="Logo on document"/>}</div><h3>Service proposal</h3><hr/><b>Prepared for</b><span className="fd-brand-placeholder"/><b>Scope of work</b><span className="fd-brand-placeholder"/><span className="fd-brand-placeholder short"/>{kit.showSeal&&<div className="fd-brand-paper-seal"><Seal kit={kit}/><small>Company branding</small></div>}</div><p>Saved branding applies to newly generated Studio and FlowDocs Pay PDFs. Previously signed or uploaded PDFs do not change.</p><button className="fd-brand-save" disabled={save.isPending||!dirty} onClick={submit}><Save size={17}/>{save.isPending?"Saving…":"Save brand kit"}</button><div className="fd-brand-safe"><ShieldCheck size={16}/> Private workspace branding</div><Link href="/studio">Open Document Studio</Link></section>
    </aside></div>}
  </div>
}
