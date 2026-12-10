import { SIGNATURE_HEIGHT, SIGNATURE_WIDTH, refineSignatureStrokes, signatureInk, signaturePen, signatureStyle, type SignatureStroke, type SignatureInk, type SignaturePen, type SignatureStyle } from "../../../shared/signatureStrokes";

export type DrawingOptions = {ink?:SignatureInk; pen?:SignaturePen};
export function paintSignature(canvas: HTMLCanvasElement, strokes: readonly SignatureStroke[], refined = false, options:DrawingOptions = {}) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.scale(canvas.width / SIGNATURE_WIDTH, canvas.height / SIGNATURE_HEIGHT);
  ctx.lineWidth = signaturePen(options.pen??"medium").width;
  const color=signatureInk(options.ink??"black").color;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const stroke of refined ? refineSignatureStrokes(strokes) : strokes) {
    const first = stroke[0];
    if (!first) continue;
    ctx.beginPath();
    if (stroke.length === 1) {
      ctx.arc(first.x, first.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.moveTo(first.x,first.y);
    for (const p of stroke.slice(1)) ctx.lineTo(p.x,p.y);
    ctx.stroke();
  }
}
export function signatureImage(strokes: readonly SignatureStroke[], refined = false, options:DrawingOptions = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = SIGNATURE_WIDTH * 3;
  canvas.height = SIGNATURE_HEIGHT * 3;
  paintSignature(canvas, strokes, refined, options);
  return canvas.toDataURL("image/png");
}
export function typedSignatureImage(name:string, styleId:SignatureStyle, ink:SignatureInk) {
  if(!name.trim())return "";
  const canvas=document.createElement("canvas");
  canvas.width=960;canvas.height=240;
  const ctx=canvas.getContext("2d");
  if(!ctx)return "";
  const style=signatureStyle(styleId);
  let size=94;
  ctx.font=style.font+" "+size+"px "+style.family;
  const measured=ctx.measureText(name.trim()).width;
  if(measured>880){size=Math.max(16, size*880/measured);ctx.font=style.font+" "+size+"px "+style.family;}
  ctx.fillStyle=signatureInk(ink).color;
  ctx.textBaseline="middle";ctx.textAlign="center";
  ctx.fillText(name.trim(),480,120,880);
  return canvas.toDataURL("image/png");
}
