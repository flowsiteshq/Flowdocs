import { z } from "zod";
export const brandColors={navy:"#17365b",blue:"#2366ae",gold:"#94702e",black:"#282b31",teal:"#176b68",red:"#ae292b"} as const;
export const brandBorders=["double","single","braided","scalloped"] as const;
export const brandStyles=["round","square","stamp"] as const;
export const brandKitSchema=z.object({
  companyName:z.string().trim().max(60).regex(new RegExp("^[\\p{L}\\p{N}\\p{M}\\p{P}\\p{Zs}&+©®™]*$","u"),"Use letters, numbers and standard punctuation."),
  monogram:z.string().trim().max(4).regex(new RegExp("^[\\p{L}\\p{N}\\p{M}]*$","u"),"Use up to four letters or numbers."),
  color:z.enum(["navy","blue","gold","black","teal","red"]),
  style:z.enum(brandStyles),
  establishedYear:z.string().trim().refine(v=>v===""||(/^\d{4}$/.test(v)&&Number(v)>=1000&&Number(v)<=new Date().getFullYear()),"Enter a four-digit established year (not a future year).").default(""),
  curvedText:z.boolean().default(false),
  border:z.enum(brandBorders).default("double"),
  sealCenter:z.enum(["monogram","logo"]).default("monogram"),
  showLogo:z.boolean(),showSeal:z.boolean(),
  logo:z.string().max(700000).nullable(),
}).superRefine((v,c)=>{
  if(v.showSeal&&(!v.companyName||(v.sealCenter==="monogram"&&!v.monogram)))c.addIssue({code:"custom",path:["companyName"],message:"Enter a company name and choose a center for the seal."});
  if((v.showLogo||v.sealCenter==="logo")&&!v.logo)c.addIssue({code:"custom",path:["logo"],message:"Upload a logo first."});
});
export type BrandKit=z.infer<typeof brandKitSchema>;
export const defaultBrandKit:BrandKit={companyName:"",monogram:"",color:"navy",style:"round",establishedYear:"",curvedText:true,border:"double",sealCenter:"monogram",showLogo:false,showSeal:false,logo:null};

// Shared seal geometry in a 200 x 200 coordinate system. The browser and PDF
// render the same paths, letter positions and decorative border patterns.
export type SealPoint={x:number;y:number};
export type SealLine={points:SealPoint[];width:number;closed:boolean};
const circle=(radius:number,n=240)=>Array.from({length:n},(_,i)=>({x:100+radius*Math.cos(i*2*Math.PI/n),y:100+radius*Math.sin(i*2*Math.PI/n)}));
const square=(radius:number)=>[{x:100-radius,y:100-radius},{x:100+radius,y:100-radius},{x:100+radius,y:100+radius},{x:100-radius,y:100+radius}];
function wave(round:boolean,phase:number,cycles:number,amplitude:number,radius:number){
  return Array.from({length:360},(_,i)=>{
    const a=i*2*Math.PI/360,d=radius+amplitude*Math.sin(cycles*a+phase);
    if(round)return {x:100+d*Math.cos(a),y:100+d*Math.sin(a)};
    const m=Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)));
    return {x:100+d*Math.cos(a)/m,y:100+d*Math.sin(a)/m};
  });
}
export function sealBorders(kit:Pick<BrandKit,"style"|"border">):SealLine[]{
  const round=kit.style==="round",outline=round?circle:square;
  const thick=kit.style==="stamp"?4:2.2;
  const line=(points:SealPoint[],width:number):SealLine=>({points,width,closed:true});
  if(kit.border==="braided")return [line(outline(96),1),line(wave(round,0,30,3.6,90),1.7),line(wave(round,Math.PI,30,3.6,90),1.7),line(outline(83),1.2)];
  if(kit.border==="scalloped")return [line(wave(round,0,24,3,93),2),line(outline(84),1.2)];
  if(kit.border==="single")return [line(outline(94),thick)];
  return [line(outline(94),thick),line(outline(85),1.2)];
}
export type SealGlyph={char:string;x:number;y:number;rotation:number;size:number};
export const sealSupportsCurvedText=(name:string)=>!new RegExp("[\\p{Script=Arabic}\\p{Script=Hebrew}]","u").test(name);
export const sealUsesCurvedText=(kit:Pick<BrandKit,"style"|"curvedText"|"companyName">)=>kit.style==="round"&&kit.curvedText&&sealSupportsCurvedText(kit.companyName);
export function curvedLetters(text:string,bottom=false):SealGlyph[]{
  const chars=Array.from(new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(text.toUpperCase())).map(part=>part.segment);
  const size=Math.min(13, 190/Math.max(chars.length,1));
  // Fit the label on the arc with consistent character spacing.
  const step=Math.min(9, 138/Math.max(chars.length-1,1),size*.84/72*180/Math.PI);
  const radius=bottom?65:70;
  return chars.map((char,i)=>{
    const angle=(i-(chars.length-1)/2)*step,a=angle*Math.PI/180;
    return {char,x:100+radius*Math.sin(a),y:100+(bottom?1:-1)*radius*Math.cos(a),rotation:bottom?-angle:angle,size};
  });
}
export function sealYear(kit:Pick<BrandKit,"establishedYear">){return kit.establishedYear?"EST. "+kit.establishedYear:"COMPANY MARK"}

export function sealPath(line:SealLine){
  return line.points.map((p,i)=>(i?"L":"M")+p.x.toFixed(2)+" "+p.y.toFixed(2)).join(" ")+(line.closed?" Z":"");
}
export function straightSealName(text:string){
  const chunks:string[]=[];let line="";
  for(const word of text.toUpperCase().split(/ +/)){
    if(line&&line.length+word.length+1>19){chunks.push(line);line=""}
    let rest=word;
    while(rest.length>19){chunks.push(rest.slice(0,19));rest=rest.slice(19)}
    if(rest)line=line?line+" "+rest:rest;
  }
  if(line)chunks.push(line);return chunks;
}
