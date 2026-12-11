import { useMemo } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { QrCode, X, Copy, Smartphone } from "lucide-react";
import { signingQrMatrix } from "@/lib/signingQr";
import { toast } from "sonner";
import "./signing-qr.css";

export default function SigningQrDialog({name,token}:{name:string;token:string}){
  const link=new URL("/sign/"+encodeURIComponent(token),window.location.origin).href;
  const matrix=useMemo(()=>signingQrMatrix(link),[link]);
  const size=matrix.length+8;
  const path=matrix.flatMap((row,y)=>row.flatMap((dark,x)=>dark?[`M${x+4} ${y+4}h1v1h-1z`]:[])).join("");
  return <Dialog.Root><Dialog.Trigger asChild><button type="button" className="fd-qr-trigger"><QrCode size={15}/> QR code</button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="fd-qr-overlay"/><Dialog.Content className="fd-qr-dialog">
      <Dialog.Close className="fd-qr-close" aria-label="Close QR code"><X size={22}/></Dialog.Close>
      <div className="fd-qr-icon"><Smartphone size={26}/></div><Dialog.Title>Sign on your phone</Dialog.Title>
      <Dialog.Description>For {name} only. Open your phone camera and scan this code to review, fill in and sign your agreement.</Dialog.Description>
      <svg className="fd-signing-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={"Private mobile signing QR code for "+name} shapeRendering="crispEdges"><rect width={size} height={size} fill="white"/><path d={path} fill="#000"/></svg>
      <p className="fd-qr-warning">This is a private signing link. Show it only to the intended signer; do not post or print it for public use.</p>
      <button className="fd-qr-copy" onClick={()=>navigator.clipboard.writeText(link).then(()=>toast.success("Private signing link copied.")).catch(()=>toast.error("Unable to copy the link."))}><Copy size={16}/> Copy private link</button>
      <Dialog.Close className="fd-qr-done">Done</Dialog.Close>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
