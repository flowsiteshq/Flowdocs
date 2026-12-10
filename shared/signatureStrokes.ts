// Signature refinement works exclusively on the signer's own captured strokes.
// It does not synthesize letters, infer missing marks, or use any external model.
export type SignaturePoint = { x: number; y: number };
export type SignatureStroke = SignaturePoint[];
export const SIGNATURE_WIDTH = 320;
export const SIGNATURE_HEIGHT = 140;

const distance = (a: SignaturePoint, b: SignaturePoint) => Math.hypot(a.x - b.x, a.y - b.y);
export function signaturePoint(clientX: number, clientY: number, rect: {left: number; top: number; width: number; height: number}): SignaturePoint {
  return {
    x: Math.max(0, Math.min(SIGNATURE_WIDTH, (clientX - rect.left) * SIGNATURE_WIDTH / Math.max(1, rect.width))),
    y: Math.max(0, Math.min(SIGNATURE_HEIGHT, (clientY - rect.top) * SIGNATURE_HEIGHT / Math.max(1, rect.height))),
  };
}
export function hasSignatureInk(strokes: readonly SignatureStroke[]) {
  return strokes.some(stroke => stroke.some((point, index) => index > 0 && distance(stroke[index - 1], point) >= 0.2));
}
export function refineSignatureStrokes(strokes: readonly SignatureStroke[]): SignatureStroke[] {
  // Smooth small pointer jitter, not distinctive corners, endpoints or pen lifts.
  return strokes.map(stroke => stroke.map((point, i) => {
    if (i === 0 || i === stroke.length - 1) return {...point};
    const prev = stroke[i - 1], next = stroke[i + 1];
    const a = distance(prev, point), b = distance(point, next);
    if (a < 0.01 || b < 0.01) return {...point};
    const cosine = ((point.x - prev.x) * (next.x - point.x) + (point.y - prev.y) * (next.y - point.y)) / (a * b);
    if (cosine < 0.1) return {...point}; // keep sharp corners and direction changes
    const dx = (prev.x + next.x - 2 * point.x) * 0.22;
    const dy = (prev.y + next.y - 2 * point.y) * 0.22;
    const scale = Math.min(1, 1.25 / Math.max(0.001, Math.hypot(dx, dy)));
    return {x: point.x + dx * scale, y: point.y + dy * scale};
  }));
}

export const SIGNATURE_INKS = [
  {id:"black",name:"Black ink",color:"#111111"},
  {id:"blue",name:"Blue ink",color:"#16458c"},
  {id:"navy",name:"Navy ink",color:"#15253f"},
] as const;
export const SIGNATURE_PENS = [
  {id:"fine",name:"Fine",width:1.5},
  {id:"medium",name:"Medium",width:2.3},
  {id:"bold",name:"Bold",width:3.5},
] as const;
export const SIGNATURE_STYLES = [
  {id:"classic",name:"Classic",font:"italic 600",family:"Georgia, serif"},
  {id:"flowing",name:"Flowing",font:"italic 400",family:"'Segoe Script', 'Brush Script MT', cursive"},
  {id:"modern",name:"Modern",font:"italic 500",family:"Arial, sans-serif"},
  {id:"formal",name:"Formal",font:"italic 400",family:"'Times New Roman', serif"},
] as const;
export type SignatureInk = typeof SIGNATURE_INKS[number]["id"];
export type SignaturePen = typeof SIGNATURE_PENS[number]["id"];
export type SignatureStyle = typeof SIGNATURE_STYLES[number]["id"];
export function signatureInk(id: SignatureInk) { return SIGNATURE_INKS.find(ink=>ink.id===id)??SIGNATURE_INKS[0]; }
export function signaturePen(id: SignaturePen) { return SIGNATURE_PENS.find(pen=>pen.id===id)??SIGNATURE_PENS[1]; }
export function signatureStyle(id: SignatureStyle) { return SIGNATURE_STYLES.find(style=>style.id===id)??SIGNATURE_STYLES[0]; }
