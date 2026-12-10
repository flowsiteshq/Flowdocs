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
// Remove unused transparent space so the exported mark fits the prepared box.
function cropTransparentMargin(canvas:HTMLCanvasElement) {
  const ctx=canvas.getContext("2d");
  if(!ctx)return canvas;
  const {width,height}=canvas;
  const pixels=ctx.getImageData(0,0,width,height).data;
  let minX=width,minY=height,maxX=-1,maxY=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(pixels[(y*width+x)*4+3]>15){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  }
  if(maxX<minX||maxY<minY)return canvas;
  const pad=8;
  minX=Math.max(0,minX-pad);minY=Math.max(0,minY-pad);maxX=Math.min(width-1,maxX+pad);maxY=Math.min(height-1,maxY+pad);
  const result=document.createElement("canvas");
  result.width=maxX-minX+1;result.height=maxY-minY+1;
  result.getContext("2d")?.drawImage(canvas,minX,minY,result.width,result.height,0,0,result.width,result.height);
  return result;
}
export function signatureImage(strokes: readonly SignatureStroke[], refined = false, options:DrawingOptions = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = SIGNATURE_WIDTH * 3;
  canvas.height = SIGNATURE_HEIGHT * 3;
  paintSignature(canvas, strokes, refined, options);
  return cropTransparentMargin(canvas).toDataURL("image/png");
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
  return cropTransparentMargin(canvas).toDataURL("image/png");
}
