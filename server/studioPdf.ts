import { PDFDocument, rgb, degrees, type PDFFont, type RGB } from "pdf-lib";
import { designFonts, normalizePdfText, pageChrome, pageFooter, palette, paper, wrapPdf } from "./pdfDesign";

import { brandColors, curvedLetters, sealBorders, sealPath, sealYear, straightSealName, type BrandKit } from "../shared/brandKit";

type PriceRow={description:string;quantity:string;unit:string;amount:string};
const currency="\\$(?:[0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\\.[0-9]{2}";
const rowPattern=new RegExp("^(.+) — ([1-9][0-9]*) × ("+currency+") = ("+currency+")$");
const totalPattern=new RegExp("^Total: ("+currency+") USD$");
const cents=(v:string)=>Number(v.replace(/[^0-9]/g,""));
// Convert only the exact FlowDocs Pay pricing block. Other user-authored
// content remains text, including a pricing section whose math does not match.
export function parsePricingBlock(lines:string[], start:number) {
  if(lines[start]?.trim()!=="## Pricing")return null;
  let i=start+1;const rows:PriceRow[]=[];
  while(i<lines.length){
    const m=lines[i].match(rowPattern);if(!m)break;
    if(m[1].length>150||rows.length>=30||Number(m[2])>10000||!Number.isSafeInteger(cents(m[3]))||!Number.isSafeInteger(cents(m[4]))||cents(m[3])*Number(m[2])!==cents(m[4]))return null;
    rows.push({description:m[1],quantity:m[2],unit:m[3],amount:m[4]});i++;
  }
  while(i<lines.length&&!lines[i].trim())i++;
  const total=lines[i]?.match(totalPattern)?.[1];
  if(!rows.length||!total||rows.reduce((sum,r)=>sum+cents(r.amount),0)!==cents(total))return null;
  if(lines[i+1]?.trim()&&!/^#{1,3}\s+/.test(lines[i+1]))return null;
  return {rows,total,end:i};
}
export async function buildStudioPdf(title:string,body:string,brand?:BrandKit){
  const pdf=await PDFDocument.create(),fonts=await designFonts(pdf);
  const width=paper.right-paper.left;
  let page=pdf.addPage([paper.width,paper.height]), y=paper.top;
  const lines=body.replace(/\r\n?/g,"\n").split("\n");
  const proposal=lines.some((_,i)=>!!parsePricingBlock(lines,i));
  const label=proposal?"PROPOSAL":"DOCUMENT";
  pageChrome(page,fonts,label);
  const logo=brand?.logo&&(brand.showLogo||(brand.showSeal&&brand.sealCenter==="logo"))?brand.logo:null;
  let embeddedLogo: Awaited<ReturnType<PDFDocument["embedPng"]>>|undefined;
  if(logo){
    const data=Buffer.from(logo.split(",")[1],"base64");
    embeddedLogo=logo.startsWith("data:image/png;")?await pdf.embedPng(data):await pdf.embedJpg(data);
    if(brand?.showLogo){const dimensions=embeddedLogo.scaleToFit(120,35);page.drawImage(embeddedLogo,{x:paper.right-dimensions.width,y:732+(35-dimensions.height)/2,...dimensions});}
  }
  function nextPage(){
    if(pdf.getPageCount()>=100)throw new Error("Document exceeds 100 pages.");
    page=pdf.addPage([paper.width,paper.height]);pageChrome(page,fonts,label+"  /  CONTINUED");y=paper.top;
  }
  function ensure(space:number){if(y-space<paper.bottom)nextPage()}
  function draw(text:string,x:number,size:number,font:PDFFont,color:RGB,baseline:number){if(text)page.drawText(normalizePdfText(text),{x,y:baseline,size,font,color})}
  function print(text:string,size:number,font:PDFFont,leading:number,color:RGB=palette.ink,x=paper.left,maxWidth=width){
    for(const part of wrapPdf(text,font,size,maxWidth)){ensure(leading);draw(part,x,size,font,color,y-size);y-=leading}
  }
  function heading(text:string){
    const wrapped=wrapPdf(text,fonts.bold,13,width-12);
    ensure(Math.min(wrapped.length,2)*19+35);
    y-=12;
    page.drawRectangle({x:paper.left,y:y-14,width:3,height:15,color:palette.teal});
    print(text,13,fonts.bold,19,palette.navy,paper.left+12,width-12);y-=6;
  }
  function table(rows:PriceRow[],total:string){
    const cols={quantity:352,unit:452,amount:552},descWidth=252;
    function right(text:string,edge:number,size:number,font:PDFFont,color:RGB,baseline:number){draw(text,edge-font.widthOfTextAtSize(text,size),size,font,color,baseline)}
    function header(){
      ensure(34);
      page.drawRectangle({x:paper.left,y:y-28,width,height:28,color:palette.navy});
      draw("DESCRIPTION",paper.left+12,8.5,fonts.bold,palette.white,y-18);
      right("QTY",cols.quantity,8.5,fonts.bold,palette.white,y-18);
      right("UNIT PRICE",cols.unit,8.5,fonts.bold,palette.white,y-18);
      right("AMOUNT",cols.amount,8.5,fonts.bold,palette.white,y-18);y-=28;
    }
    ensure(80);header();
    rows.forEach((r,index)=>{
      const parts=wrapPdf(r.description,fonts.regular,10.5,descWidth);
      const h=Math.max(35,parts.length*15+16);
      if(y-h<paper.bottom){nextPage();header()}
      if(index%2===0)page.drawRectangle({x:paper.left,y:y-h,width,height:h,color:palette.tint});
      parts.forEach((part,i)=>draw(part,paper.left+12,10.5,fonts.regular,palette.ink,y-18-i*15));
      right(r.quantity,cols.quantity,10.5,fonts.regular,palette.ink,y-18);
      right(r.unit,cols.unit,10.5,fonts.regular,palette.ink,y-18);
      right(r.amount,cols.amount,10.5,fonts.bold,palette.navy,y-18);
      y-=h;page.drawLine({start:{x:paper.left,y},end:{x:paper.right,y},color:palette.line,thickness:.6});
    });
    y-=12;ensure(60);
    page.drawRectangle({x:paper.left,y:y-50,width,height:50,color:palette.tint,borderColor:palette.line,borderWidth:.8});
    draw("Total (USD)",paper.left+14,12,fonts.bold,palette.navy,y-30);
    right(total,paper.right-14,23,fonts.display,palette.navy,y-33);y-=61;
  }
  try{
    print(title,31,fonts.display,37,palette.navy);y-=14;
    page.drawLine({start:{x:paper.left,y},end:{x:paper.right,y},color:palette.line,thickness:.9});y-=12;
    for(let i=0;i<lines.length;i++){
      const line=lines[i];if(!line.trim()){y-=7;continue}
      const pricing=parsePricingBlock(lines,i);
      if(pricing){ensure(130);heading("Pricing");table(pricing.rows,pricing.total);i=pricing.end;continue}
      const h=line.match(/^#{1,3}\s+(.+)$/);
      if(h){heading(h[1]);continue}
      const b=line.match(/^[-*]\s+(.+)$/);
      if(b){ensure(16);draw("•",paper.left+3,10.5,fonts.bold,palette.teal,y-10.5);print(b[1],10.5,fonts.regular,16,palette.ink,paper.left+17,width-17)}
      else print(line,10.5,fonts.regular,16);
    }
    if(brand?.showSeal&&brand.companyName&&(brand.monogram||embeddedLogo)){
      ensure(167);y-=14;
      const hex=brandColors[brand.color];const c=rgb(parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255);
      const scale=.65,left=paper.left,top=y,px=(v:number)=>left+v*scale,py=(v:number)=>top-v*scale;
      for(const border of sealBorders(brand))page.drawSvgPath(sealPath(border),{x:left,y:top,scale,borderColor:c,borderWidth:border.width});
      const centered=(value:string,x:number,baseline:number,size:number,font:PDFFont,rotation=0)=>{
        const n=normalizePdfText(value),w=font.widthOfTextAtSize(n,size*scale),angle=-rotation*Math.PI/180;
        if(n.trim())page.drawText(n,{x:px(x)-Math.cos(angle)*w/2,y:py(baseline)-Math.sin(angle)*w/2,size:size*scale,font,color:c,rotate:degrees(-rotation)});
      };
      const curved=brand.style==="round"&&brand.curvedText;
      if(curved){
        for(const g of [...curvedLetters(brand.companyName),...curvedLetters(sealYear(brand),true)])centered(g.char,g.x,g.y,g.size,fonts.bold,g.rotation);
      }else{
        const names=straightSealName(brand.companyName);
        const nameSize=Math.min(11,34/Math.max(names.length,1));
        names.forEach((name,i)=>centered(name,100,34+i*(nameSize+1),Math.min(nameSize,120/Math.max(name.length*.75,1)),fonts.bold));
        centered(sealYear(brand),100,166,10,fonts.bold);
      }
      if(brand.sealCenter==="logo"&&embeddedLogo){
        const dimensions=embeddedLogo.scaleToFit(70*scale,62*scale);
        page.drawImage(embeddedLogo,{x:px(100)-dimensions.width/2,y:py(100)-dimensions.height/2,...dimensions});
      }else{
        const size=Math.min(brand.style==="stamp"?43:35,88/Math.max(brand.monogram.length*.75,1));
        centered(brand.monogram.toUpperCase(),100,100+size*.34,size,brand.style==="stamp"?fonts.bold:fonts.display);
      }
      if(brand.establishedYear)centered("COMPANY MARK",100,137,7,fonts.bold);
      draw("COMPANY BRANDING",paper.left+148,9,fonts.bold,palette.muted,py(96));
      draw("Decorative company seal; not a signature or verification.",paper.left+148,9,fonts.regular,palette.muted,py(114));y-=140;
    }
    const finalPages=pdf.getPages();finalPages.forEach((p,i)=>pageFooter(p,fonts,i+1,finalPages.length,label));
    pdf.setTitle(title);pdf.setCreator("FlowDocs");
    return {bytes:await pdf.save(),pageCount:finalPages.length};
  }catch(e){if(e instanceof Error&&e.message.includes("WinAnsi"))throw new Error("This PDF font does not support some characters in the text. Replace unsupported characters before exporting.");throw e}
}
