import {lazy,Suspense,useState} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {Eye,FileText,Signature,ShieldCheck,Download,X,PenLine,CalendarDays,Type} from "lucide-react";
import {signerLabel,signerColor,type DraftSigner} from "../../../shared/draftSigners";
import "./prepared-document-preview.css";

const PdfViewer=lazy(()=>import("../pages/DocumentViewerPage").then(m=>({default:m.PdfViewer})));
export type PreviewField={type:string;label:string;page:number;isRequired:boolean;signerOrder?:number};
export type PreparedPreview={url:string;title:string;pageCount:number;fields:PreviewField[];signers:DraftSigner[];signingMode:"parallel"|"sequential"};
export default function PreparedDocumentPreview({preview,onClose}:{preview:PreparedPreview;onClose:()=>void}){
  const [signer,setSigner]=useState<number|null>(null);
  const fields=preview.fields.filter(f=>f.type!=="seal"&&f.type!=="logo"&&(f.signerOrder??1)===signer);
  const title=signer===null?"Clean document":signerLabel(signer,preview.signers);
  return <Dialog.Root open onOpenChange={open=>{if(!open)onClose()}}>
    <Dialog.Portal><Dialog.Overlay className="fd-prepared-preview-overlay"/><Dialog.Content className="fd-prepared-preview-dialog">
      <header className="fd-preview-header"><div className="fd-preview-heading"><div className="fd-preview-icon"><Eye size={23}/></div><div><Dialog.Title>Preview before sending</Dialog.Title><Dialog.Description>{preview.title} · {preview.pageCount} page{preview.pageCount===1?"":"s"} · Read-only draft preview</Dialog.Description></div></div>
        <div className="fd-preview-header-actions"><a download={preview.title+" - preview.pdf"} href={preview.url}><Download size={16}/> Download preview PDF</a><Dialog.Close className="fd-preview-close"><X size={18}/> Back to design</Dialog.Close></div>
      </header>
      <div className="fd-preview-mode-bar"><div className="fd-preview-modes" role="group" aria-label="Preview mode"><button aria-pressed={signer===null} onClick={()=>setSigner(null)}><FileText size={16}/> Clean document</button>{preview.signers.map((_,i)=><button key={i} aria-pressed={signer===i+1} onClick={()=>setSigner(i+1)}><span className="fd-preview-signer-dot" style={{background:signerColor(i+1)}}>{i+1}</span>{signerLabel(i+1,preview.signers)}</button>)}</div><span><ShieldCheck size={15}/> Nothing is sent or signed</span></div>
      <div className={`fd-preview-body ${signer!==null?"fd-preview-with-signer":""}`}>
        <div className="fd-preview-pdf"><Suspense fallback={<p role="status">Loading PDF preview…</p>}><PdfViewer url={preview.url}/></Suspense></div>
        {signer!==null&&<aside className="fd-preview-signer-panel"><span className="fd-preview-kicker">RECIPIENT PREVIEW</span><h2>{title}</h2><p>Review the fields assigned to this signer. Recipients see the PDF and complete their own fields in the signing form.</p>
          <div className="fd-preview-route">{preview.signingMode==="sequential"?"Signs in numerical order":"Signs at the same time as other recipients"}</div>
          {fields.some(f=>f.type==="signature")&&<div className="fd-preview-signature-method"><Signature size={22}/><div><strong>Signature Studio</strong><p>Recipients can type, draw or upload their own signature.</p></div></div>}
          <h3>Fields to complete ({fields.length})</h3>{fields.length?fields.map((f,i)=>{const Icon=f.type==="signature"?Signature:f.type==="initials"?PenLine:f.type==="date"?CalendarDays:Type;return <div key={i} className="fd-preview-field"><div><Icon size={16}/><strong>{f.label}</strong><span>{f.isRequired?"Required":"Optional"}</span></div><p>Page {f.page}</p><div className="fd-preview-field-placeholder">{f.type==="signature"?"Recipient signature":f.type==="date"?"MM/DD/YYYY":f.label==="Checkbox"?"Yes / No": "Recipient enters value"}</div></div>}):<p>No fields are assigned to this signer. Return to design to add fields.</p>}
          <div className="fd-preview-consent"><ShieldCheck size={16}/> Preview only. Actual electronic signature consent and completion occur on the recipient’s private signing page after you send.</div>
        </aside>}
      </div>
      <footer className="fd-preview-footer"><span>{signer===null?"This is the branded PDF recipients will receive, before signing.":`Showing fields for ${title} only.`}</span><Dialog.Close>Back to design</Dialog.Close></footer>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
