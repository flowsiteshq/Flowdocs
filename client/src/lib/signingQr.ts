import QRCode from "./vendor/qrcode/index.js";

/** Encode a private signing URL locally, without disclosing it to a QR service. */
export function signingQrMatrix(url:string):boolean[][] {
  // The signing URL is ASCII (URL serializes non-ASCII paths/hosts).
  const qr=new QRCode(-1,0); // medium error correction
  qr.addData(url);qr.make();
  const size=qr.getModuleCount();
  return Array.from({length:size},(_,r)=>Array.from({length:size},(_,c)=>qr.isDark(r,c)));
}
