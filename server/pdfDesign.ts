import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { drawPdfText, normalizePdfText, pdfTextWidth, preparePdfText } from "./pdfText";
export { drawPdfText, normalizePdfText, pdfTextWidth, pdfTextDirection, UnsupportedPdfTextError } from "./pdfText";

export const paper = { width: 612, height: 792, left: 48, right: 564, bottom: 58, top: 708 };
export const palette = {
  navy: rgb(.055,.12,.23), blue: rgb(.10,.34,.66), teal: rgb(.12,.48,.57),
  ink: rgb(.13,.18,.25), muted: rgb(.35,.42,.50), line: rgb(.84,.88,.92),
  tint: rgb(.94,.97,.99), white: rgb(1,1,1),
};
export function wrapPdf(text:string, font:PDFFont, size:number, width:number) {
  const out:string[]=[]; let line="";
  const graphemes=new Intl.Segmenter(undefined,{granularity:"grapheme"});
  for(const word of normalizePdfText(text).split(/ +/)){
    const candidate=line?line+" "+word:word;
    if(pdfTextWidth(candidate,font,size)<=width){line=candidate;continue}
    if(line){out.push(line);line=""}
    for(const {segment} of Array.from(graphemes.segment(word))){if(line&&pdfTextWidth(line+segment,font,size)>width){out.push(line);line=""}line+=segment}
  }
  if(line||!out.length)out.push(line);
  return out;
}
export async function designFonts(pdf:PDFDocument,content=""){
  const fonts={regular:await pdf.embedFont(StandardFonts.Helvetica),bold:await pdf.embedFont(StandardFonts.HelveticaBold),display:await pdf.embedFont(StandardFonts.TimesRomanBold),italic:await pdf.embedFont(StandardFonts.TimesRomanItalic)};
  await preparePdfText(pdf,fonts,content);
  return fonts;
}
export type DesignFonts=Awaited<ReturnType<typeof designFonts>>;
export function pageChrome(page:PDFPage, fonts:DesignFonts, label:string){
  page.drawRectangle({x:0,y:paper.height-7,width:paper.width,height:7,color:palette.navy});
  page.drawRectangle({x:paper.left,y:748,width:23,height:4,color:palette.teal});
  drawPdfText(page,label,{x:paper.left+33,y:745,size:9,font:fonts.bold,color:palette.muted});
  page.drawLine({start:{x:paper.left,y:730},end:{x:paper.right,y:730},color:palette.line,thickness:.7});
}
export function pageFooter(page:PDFPage,fonts:DesignFonts,index:number,total:number,label="DOCUMENT"){
  page.drawLine({start:{x:paper.left,y:42},end:{x:paper.right,y:42},color:palette.line,thickness:.7});
  drawPdfText(page,"FlowDocs  /  "+label,{x:paper.left,y:27,size:8,font:fonts.regular,color:palette.muted});
  const text=`PAGE ${index} OF ${total}`;
  drawPdfText(page,text,{x:paper.right-pdfTextWidth(text,fonts.bold,8),y:27,size:8,font:fonts.bold,color:palette.muted});
}
