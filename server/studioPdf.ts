import { PDFDocument, type PDFFont, type RGB } from "pdf-lib";
import { designFonts, drawPdfText, pdfTextWidth, pdfTextDirection, pageChrome, pageFooter, palette, paper, wrapPdf } from "./pdfDesign";

import { type BrandKit } from "../shared/brandKit";

import { applyCompanySeals } from "./sealPdf";
import { normalizeFieldGeometry } from "../shared/fieldGeometry";
import {quickSigningFields} from "../shared/kaiSigning";
import type { SealPlacement } from "../shared/sealPlacement";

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
export async function buildStudioPdf(title:string,body:string,brand?:BrandKit,signerNames?:string[]){
  const pdf=await PDFDocument.create(),fonts=await designFonts(pdf,[title,body,...(signerNames??[]),brand?.companyName??"",brand?.monogram??""].join("\n"));
  const width=paper.right-paper.left;
  let page=pdf.addPage([paper.width,paper.height]), y=paper.top;
  const lines=body.replace(/\r\n?/g,"\n").split("\n");
  const proposal=lines.some((_,i)=>!!parsePricingBlock(lines,i));
  const label=proposal?"PROPOSAL":"DOCUMENT";
  pageChrome(page,fonts,label);
  const logo=brand?.showLogo&&brand.logo;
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
  function draw(text:string,x:number,size:number,font:PDFFont,color:RGB,baseline:number,maxWidth?:number,direction?:"ltr"|"rtl"){if(text)drawPdfText(page,text,{x,y:baseline,size,font,color,maxWidth,align:maxWidth?"start":"left",direction})}
  function print(text:string,size:number,font:PDFFont,leading:number,color:RGB=palette.ink,x=paper.left,maxWidth=width){
    const direction=pdfTextDirection(text);
    for(const part of wrapPdf(text,font,size,maxWidth)){ensure(leading);draw(part,x,size,font,color,y-size,maxWidth,direction);y-=leading}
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
    function right(text:string,edge:number,size:number,font:PDFFont,color:RGB,baseline:number){draw(text,edge-pdfTextWidth(text,font,size),size,font,color,baseline)}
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
    let sealPlacement:SealPlacement|undefined;
    if(brand?.showSeal&&brand.companyName&&(brand.monogram||(brand.sealCenter==="logo"&&brand.logo))){
      ensure(167);y-=14;
      const geometry=normalizeFieldGeometry({x:Math.round(paper.left/paper.width*100),y:Math.round((paper.height-y)/paper.height*100),width:Math.round(130/paper.width*600),height:Math.round(130/paper.height*800)});
      sealPlacement={page:pdf.getPageCount(),...geometry};
    }
    const basePages=pdf.getPageCount();
    const signingFields=signerNames?.length?quickSigningFields(basePages,signerNames.length):[];
    if(signerNames?.length){
      for(let i=0;i<signerNames.length;i++){
        if(i%4===0){nextPage();print("Electronic signatures",24,fonts.display,32,palette.navy);print("Review the agreement above before signing.",10.5,fonts.regular,16);}
        const f=signingFields[i*2],top=paper.height*(1-f.y/100);
        const label="Signer "+(i+1)+" — "+signerNames[i];
        wrapPdf(label,fonts.bold,11,paper.right-paper.left).slice(0,2).forEach((line,j)=>draw(line,paper.left,11,fonts.bold,palette.navy,top+24-j*13));
        for(const field of signingFields.slice(i*2,i*2+2)){
          const x=paper.width*field.x/100,w=paper.width*field.width/600,h=paper.height*field.height/800;
          page.drawRectangle({x,y:top-h,width:w,height:h,borderWidth:.8,borderColor:palette.line});
          draw(field.label,x+4,8,fonts.regular,palette.muted,top-h-10);
        }
      }
    }
    const finalPages=pdf.getPages();finalPages.forEach((p,i)=>pageFooter(p,fonts,i+1,finalPages.length,label));
    pdf.setTitle(title);pdf.setCreator("FlowDocs");
    const baseBytes=await pdf.save();
    const bytes=sealPlacement&&brand?await applyCompanySeals(baseBytes,brand,[sealPlacement]):baseBytes;
    return {bytes,pageCount:finalPages.length,baseBytes:sealPlacement?baseBytes:undefined,sealPlacement,signingFields};
  }catch(e){if(e instanceof Error&&e.message.includes("WinAnsi"))throw new Error("This PDF font does not support some characters in the text. Replace unsupported characters before exporting.");throw e}
}
