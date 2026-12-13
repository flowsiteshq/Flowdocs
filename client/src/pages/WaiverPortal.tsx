import {useEffect,useMemo,useState} from "react";
import {Link,useSearch} from "wouter";
import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,CheckCircle2,ClipboardCheck,Copy,ExternalLink,ImagePlus,LayoutTemplate,ShieldCheck,Tablet,UserRound,UsersRound} from "lucide-react";
import {trpc} from "@/lib/trpc";
import {toast} from "sonner";
import {signingQrMatrix} from "@/lib/signingQr";
import {defaultWaiverPortal,orderedPortalForms,portalAudience,publicPortalCards,waiverPortalSchema,type WaiverPortalConfig,type WaiverPortalCard,type PortalWaiver} from "../../../shared/waiverPortal";
import "./waiver-suite.css";
import "./waiver-portal.css";

const portalUrl=(slug:string)=>new URL("/w/"+slug,window.location.origin).href;
const copy=(url:string)=>navigator.clipboard.writeText(url).then(()=>toast.success("Portal link copied")).catch(()=>toast.error("Copy the link from the address field."));
function PortalQR({url}:{url:string}){
 const matrix=useMemo(()=>signingQrMatrix(url),[url]),size=matrix.length+8;
 const path=matrix.flatMap((row,y)=>row.flatMap((dark,x)=>dark?["M"+(x+4)+" "+(y+4)+"h1v1h-1z"]:[])).join("");
 return <svg className="wvp-qr" viewBox={"0 0 "+size+" "+size} role="img" aria-label="Waiver portal QR code" shapeRendering="crispEdges"><rect width={size} height={size} fill="white"/><path d={path} fill="black"/></svg>;
}

function ImageField({label,value,onChange}:{label:string;value:string|null;onChange:(value:string|null)=>void}){
 return <div className="wvp-image-field"><strong>{label}</strong>{value&&<img src={value} alt={label}/>}<div className="wv-actions"><label className="wv-button wvp-file-button"><ImagePlus size={16}/> {value?"Replace image":"Upload image"}<input type="file" accept="image/png,image/jpeg" aria-label={"Upload "+label.toLowerCase()} onChange={e=>{
  const f=e.target.files?.[0];e.target.value="";if(!f)return;
  if(!["image/png","image/jpeg"].includes(f.type)||f.size>512000){toast.error("Choose a JPG or PNG under 500 KB.");return;}
  const reader=new FileReader();reader.onload=()=>onChange(String(reader.result));reader.onerror=()=>toast.error("Unable to read image.");reader.readAsDataURL(f);
 }}/></label>{value&&<button type="button" className="wv-button" onClick={()=>onChange(null)}>Remove</button>}</div></div>;
}
type PageData=Pick<WaiverPortalConfig,"businessName"|"welcomeTitle"|"welcomeMessage"|"color"|"logo"|"banner">&{cards:ReturnType<typeof publicPortalCards>};
function PortalLayout({data,slug,kiosk=false,preview=false}:{data:PageData;slug:string;kiosk?:boolean;preview?:boolean}){
 return <div className={"wvp-guest "+(kiosk?"wvp-kiosk":"")} style={{"--portal-color":data.color} as React.CSSProperties}>
  <header className={"wvp-header "+(data.banner?"wvp-has-banner":"")} style={data.banner?{backgroundImage:"linear-gradient(0deg, #0b172bdb, #0b172b66), url("+data.banner+")"}:undefined}>
   {data.logo?<img className="wvp-logo" src={data.logo} alt={(data.businessName||"Business")+" logo"}/>:<div className="wvp-mark"><ShieldCheck size={30}/></div>}
   <span>{data.businessName||"Your business name"}</span><h1>{data.welcomeTitle||"Choose a waiver"}</h1>{data.welcomeMessage&&<p>{data.welcomeMessage}</p>}
  </header>
  <section className="wvp-choices" aria-label="Available waivers"><div className="wvp-choice-heading"><h2>Select your waiver</h2><span>{data.cards.length} available</span></div>
  {data.cards.length===0?<div className="wvp-no-forms"><ClipboardCheck size={32}/><h3>No waivers available</h3><p>{preview?"Publish a waiver in My waivers to see it here.":"Please ask a staff member for assistance."}</p></div>:data.cards.map(card=>{
   const content=<>{card.image?<img className="wvp-card-image" src={card.image} alt=""/>:<span className="wvp-card-symbol">{card.signerPolicy==="self"?<UserRound size={25}/>:card.signerPolicy==="guardian"?<UsersRound size={25}/>:<ClipboardCheck size={25}/>}</span>}<div className="wvp-card-copy"><span className="wvp-audience">{portalAudience(card.signerPolicy)}</span><h3>{card.title}</h3>{card.description&&<p>{card.description}</p>}<small>Valid for {card.validityDays} days after signing</small></div><span className="wvp-arrow"><ArrowRight size={21}/></span></>;
   return preview?<div className="wvp-card" key={card.token}>{content}</div>:<Link key={card.token} className="wvp-card" href={"/waiver/sign/"+card.token+"?portal="+encodeURIComponent(slug)+(kiosk?"&kiosk=1":"")}>{content}</Link>;
  })}</section>
  <footer><ShieldCheck size={15}/> Secure digital waivers · Powered by FlowDocs <a href="/privacy" target="_blank" rel="noreferrer">Privacy</a></footer>
 </div>;
}
export function PublicWaiverPortal({slug}:{slug:string}){
 const search=useSearch(),kiosk=new URLSearchParams(search).get("kiosk")==="1";
 const query=trpc.waiverPortal.publicPage.useQuery({slug},{retry:false,refetchOnWindowFocus:true,refetchOnMount:"always",refetchInterval:kiosk?30000:false});
 if(query.isLoading)return <main className="wv-public"><p>Loading waiver portal…</p></main>;
 if(query.isError||!query.data)return <main className="wv-public"><section className="wv-panel wv-empty"><ShieldCheck size={40}/><h1>Waiver portal unavailable</h1><p>Ask the business for its current waiver link.</p><button className="wv-button" onClick={()=>query.refetch()}>Try again</button></section></main>;
 return <main className="wvp-public"><PortalLayout data={query.data} slug={slug} kiosk={kiosk}/></main>;
}

export function WaiverPortalDesigner({forms}:{forms:PortalWaiver[]}){
 const query=trpc.waiverPortal.get.useQuery(),brand=trpc.brandKit.get.useQuery(),workspace=trpc.workspace.preferences.useQuery();
 const [config,setConfig]=useState<WaiverPortalConfig|null>(null),[revision,setRevision]=useState(0),[saved,setSaved]=useState<WaiverPortalConfig|null>(null),[error,setError]=useState(""),[qr,setQr]=useState(false);
 const utils=trpc.useUtils();
 useEffect(()=>{
  if(config||!query.isSuccess||!brand.isFetched||!workspace.isFetched)return;
  if(query.data){setConfig(query.data.config);setSaved(query.data.config);setRevision(query.data.revision);}
  else{const initial=defaultWaiverPortal(workspace.data?.organizationName||brand.data?.companyName||"");setConfig({...initial,logo:brand.data?.logo??null});}
 },[config,query.data,query.isSuccess,brand.isFetched,workspace.isFetched,brand.data,workspace.data]);
 const mutation=trpc.waiverPortal.save.useMutation({onSuccess:r=>{setConfig(r.config);setSaved(r.config);setRevision(r.revision);setError("");utils.waiverPortal.get.invalidate();toast.success(r.config.published?"Waiver portal published":"Portal saved privately");},onError:e=>setError(e.message)});
 if(query.isError)return <section className="wv-panel"><h2>Portal Designer</h2><p role="alert">{query.error.message}</p><button className="wv-button" onClick={()=>query.refetch()}>Retry</button></section>;
 if(!config)return <section className="wv-panel"><p>Loading Portal Designer…</p></section>;
 const ordered=orderedPortalForms(forms,config);
 const visible=publicPortalCards(forms,config);
 const update=(patch:Partial<WaiverPortalConfig>)=>{setError("");setConfig(c=>c?{...c,...patch}:c)};
 const updateCard=(id:number,patch:Partial<WaiverPortalCard>)=>update({cards:ordered.map(({form,card})=>form.id===id?{...card,...patch}:card)});
 const move=(index:number,amount:number)=>{const cards=ordered.map(x=>x.card),to=index+amount;if(to<0||to>=cards.length)return;[cards[index],cards[to]]=[cards[to],cards[index]];update({cards});};
 const save=(published:boolean)=>{
  const parsed=waiverPortalSchema.safeParse({...config,published});
  if(!parsed.success){setError(parsed.error.issues[0]?.message||"Review the portal details.");return;}
  if(published&&!visible.length){setError("Publish at least one waiver and enable it on this portal first.");return;}
  setError("");mutation.mutate({config:parsed.data,expectedRevision:revision});
 };
 const url=saved?portalUrl(saved.slug):null;
 const dirty=!saved||JSON.stringify(saved)!==JSON.stringify(config);
 return <section className="wvp-designer"><div className="wv-heading"><div><h2>Waiver Portal Designer</h2><p>One page, one QR code, all your waivers. Customize what customers see and publish when ready.</p></div><span className={"wv-tag "+(saved?.published?"wv-published":"wv-draft")}>{saved?.published?"Published":"Private draft"}</span></div>
 <div className="wvp-editor-grid">
  <div className="wvp-editor">
   <section className="wv-panel"><h3>Business branding</h3><label>Business name<input maxLength={100} value={config.businessName} onChange={e=>update({businessName:e.target.value})} placeholder="Your business or venue"/></label>
    <label>Permanent portal address<div className="wvp-slug"><span>myflowdoc.com/w/</span><input aria-label="Portal address" maxLength={48} disabled={!!saved} value={config.slug} onChange={e=>update({slug:e.target.value.toLowerCase()})} placeholder="your-business"/></div></label><p className="wv-muted">Choose the address carefully. It stays the same to keep printed QR codes working.</p>
    <label>Welcome headline<input maxLength={100} value={config.welcomeTitle} onChange={e=>update({welcomeTitle:e.target.value})}/></label><label>Welcome message<textarea rows={3} maxLength={800} value={config.welcomeMessage} onChange={e=>update({welcomeMessage:e.target.value})}/></label>
    <label>Brand color <div className="wvp-color"><input aria-label="Brand color" type="color" value={config.color} onChange={e=>update({color:e.target.value})}/><span>{config.color.toUpperCase()}</span></div></label>
    <div className="wvp-image-grid"><ImageField label="Business logo" value={config.logo} onChange={logo=>update({logo})}/><ImageField label="Banner photo" value={config.banner} onChange={banner=>update({banner})}/></div>
    {brand.data?.logo&&<button className="wv-button" type="button" onClick={()=>update({logo:brand.data!.logo})}>Use Brand & Seal logo</button>}<p className="wv-muted">PNG or JPG, each under 500 KB and up to 1600 × 1600 pixels.</p>
   </section>
   <section className="wv-panel"><div className="wv-heading"><div><h3>Waivers on this portal</h3><p>Set the order, audience, image and description. Draft or paused forms never appear to guests.</p></div><Link className="wv-button" href="/studio?mode=waiver">Create waiver</Link></div>
    <label className="wv-check"><input type="checkbox" checked={config.autoInclude} onChange={e=>update({autoInclude:e.target.checked})}/> Automatically include newly published waivers</label>
    {ordered.length===0?<p>No waiver forms yet. Create an adult, child, event or other waiver in Document Studio.</p>:ordered.map(({form,card},i)=><div className="wvp-edit-card" key={form.id}>
     <div className="wvp-edit-head"><span className="wvp-order">{i+1}</span><div><strong>{form.title}</strong><p>{portalAudience(form.signerPolicy)} · {form.active?"Published":"Not published"}</p></div><div className="wvp-order-buttons"><button className="wv-button" disabled={i===0} aria-label={"Move "+form.title+" up"} onClick={()=>move(i,-1)}><ArrowUp size={15}/></button><button className="wv-button" disabled={i===ordered.length-1} aria-label={"Move "+form.title+" down"} onClick={()=>move(i,1)}><ArrowDown size={15}/></button></div></div>
     <label className="wv-check"><input type="checkbox" checked={card.visible} onChange={e=>updateCard(form.id,{visible:e.target.checked})}/> Show on portal</label><label>Guest-facing description<textarea rows={2} maxLength={400} value={card.description} placeholder="e.g. For participants under 18; completed by a parent." onChange={e=>updateCard(form.id,{description:e.target.value})}/></label>
     <ImageField label="Waiver image" value={card.image} onChange={image=>updateCard(form.id,{image})}/><Link className="wvp-edit-link" href={"/studio?mode=waiver&id="+form.id}>Edit waiver and signer requirements <ArrowRight size={14}/></Link>
    </div>)}
   </section>
  </div>
  <div className="wvp-preview-column"><div className="wvp-preview-label"><LayoutTemplate size={17}/> Live guest preview</div><PortalLayout data={{...config,cards:visible}} slug={config.slug} preview/>
   <section className="wv-panel wvp-publish"><h3>Publish your portal</h3><p>{visible.length} published waiver{visible.length===1?"":"s"} will be shown to guests.</p>{error&&<p className="wvp-error" role="alert">{error}</p>}
    <button className="wv-button wv-primary" disabled={mutation.isPending} onClick={()=>save(true)}>{mutation.isPending?"Saving…":saved?.published?"Publish changes":"Publish portal"} <ArrowRight size={16}/></button>
    {!saved?.published&&<button className="wv-button" disabled={mutation.isPending} onClick={()=>save(false)}>Save private draft</button>}
    {saved?.published&&<button className="wv-button" disabled={mutation.isPending} onClick={()=>{if(window.confirm("Unpublish this landing page? Individual published waiver links will keep working."))mutation.mutate({config:{...saved,published:false},expectedRevision:revision})}}>Unpublish portal</button>}
    {dirty&&saved?.published&&<p className="wv-muted">Unpublished edits are visible only in this preview until saved.</p>}
    {saved?.published&&url&&<div className="wvp-share"><h3>Share your live portal</h3><input aria-label="Public portal link" readOnly value={url} onFocus={e=>e.target.select()}/><div className="wv-actions"><button className="wv-button" onClick={()=>copy(url)}><Copy size={16}/> Copy link</button><a className="wv-button" href={url} target="_blank" rel="noreferrer"><ExternalLink size={16}/> Open portal</a><a className="wv-button" href={url+"?kiosk=1"} target="_blank" rel="noreferrer"><Tablet size={16}/> Kiosk mode</a><button className="wv-button" onClick={()=>setQr(!qr)}>{qr?"Hide QR code":"Show QR code"}</button></div>{qr&&<div className="wvp-print-qr"><strong>{saved.businessName}</strong><PortalQR url={url}/><p>Scan to sign a waiver</p><small>{url}</small><button className="wv-button" onClick={()=>window.print()}>Print QR code</button></div>}</div>}
   </section>
  </div>
 </div></section>;
}
