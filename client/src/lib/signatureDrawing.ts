import { SIGNATURE_HEIGHT, SIGNATURE_WIDTH, refineSignatureStrokes, type SignatureStroke } from "../../../shared/signatureStrokes";

export function paintSignature(canvas: HTMLCanvasElement, strokes: readonly SignatureStroke[], refined = false) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.scale(canvas.width / SIGNATURE_WIDTH, canvas.height / SIGNATURE_HEIGHT);
  ctx.lineWidth = refined ? 2.2 : 2;
  ctx.strokeStyle = "#111111";
  ctx.fillStyle = "#111111";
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
export function signatureImage(strokes: readonly SignatureStroke[], refined = false) {
  const canvas = document.createElement("canvas");
  canvas.width = SIGNATURE_WIDTH * 2;
  canvas.height = SIGNATURE_HEIGHT * 2;
  paintSignature(canvas, strokes, refined);
  return canvas.toDataURL("image/png");
}
