import { refineSignatureStrokes, type SignatureStroke } from "./signatureStrokes";

export type StrokeAdjustment={stroke:number;position:number;dx:number;dy:number};
export type SignatureFinish={smooth:number;taper:number;slant:number;stretch:number;weight:number};
export const defaultSignatureFinish:SignatureFinish={smooth:45,taper:35,slant:0,stretch:100,weight:100};
const clamp=(v:number,min:number,max:number)=>Number.isFinite(v)?Math.min(max,Math.max(min,v)):min;
export function strokeProgress(stroke:readonly {x:number;y:number}[]){
  const d=[0];for(let i=1;i<stroke.length;i++)d.push(d[i-1]+Math.hypot(stroke[i].x-stroke[i-1].x,stroke[i].y-stroke[i-1].y));
  const total=d.at(-1)||1;return d.map(v=>v/total);
}
// Only the user's own captured points are transformed. No letters or strokes
// are generated, and the original drawing is never mutated.
export function finishSignatureStrokes(strokes:readonly SignatureStroke[],finish:SignatureFinish,adjustments:readonly StrokeAdjustment[]=[]):SignatureStroke[]{
  const smooth=clamp(finish.smooth,0,100)/100;
  const shear=Math.tan(clamp(finish.slant,-18,18)*Math.PI/180);
  const stretch=clamp(finish.stretch,80,120)/100;
  const smoothed=refineSignatureStrokes(strokes);
  return strokes.map((stroke,index)=>{
    const progress=strokeProgress(stroke);
    const edit=adjustments.find(a=>a.stroke===index);
    return stroke.map((point,i)=>{
      const target=smoothed[index][i];
      let x=point.x+(target.x-point.x)*smooth,y=point.y+(target.y-point.y)*smooth;
      if(edit){
        const distance=Math.abs(progress[i]-clamp(edit.position,0,100)/100);
        const influence=Math.max(0,1-distance/.25);
        const falloff=influence*influence*(3-2*influence);
        x+=clamp(edit.dx,-14,14)*falloff;y+=clamp(edit.dy,-14,14)*falloff;
      }
      return {x:160+(x-160)*stretch+(70-y)*shear,y};
    });
  });
}
export function taperedStrokeWidth(base:number,progress:number,taper:number,angle:number,weight:number){
  const amount=clamp(taper,0,100)/100;
  const ends=Math.sin(Math.PI*clamp(progress,0,1));
  const nib=.72+.28*Math.abs(Math.sin(angle+.5));
  return Math.max(.25,base*clamp(weight,60,170)/100*((1-amount)+amount*(.3+.7*Math.pow(ends,.45))*nib));
}
