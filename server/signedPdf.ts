import { PDFDocument, rgb } from "pdf-lib";
import { designFonts, drawPdfText, pdfTextWidth, pdfTextDirection, pageChrome, pageFooter, palette, paper, wrapPdf } from "./pdfDesign";
import { pdfFieldBox } from "../shared/fieldGeometry";

export type CompletionField = { fieldType: string; label: string; page: number; x: number; y: number; width: number; height: number; value: string | null; signatureKey?: string | null };
export type CompletionSigner = { name: string; email: string; signedAt: Date | null };

export async function buildSignedPdf(source: Buffer | Uint8Array, fields: CompletionField[], signers: CompletionSigner[], title: string, readImage: (key: string) => Promise<Buffer | Uint8Array>) {
  const pdf = await PDFDocument.load(source);
  const fonts = await designFonts(pdf, [title, ...fields.filter(field=>!(field.fieldType==="signature"&&field.signatureKey)).map(field=>field.value??""), ...signers.flatMap(signer=>[signer.name,signer.email])].join("\n"));
  const normal = fonts.regular;
  const italic = fonts.italic;
  const ink = rgb(.08,.08,.08);
  for (const field of fields) {
    if (!field.value) continue;
    const page = pdf.getPage(field.page - 1);
    const { width, height } = page.getSize();
    // Display and PDF output share the same page-relative field geometry.
    const box=pdfFieldBox(field,width,height);
    const {x,top,width:maxW,height:maxH}=box;
    if(maxW<=0||maxH<=0)continue;
    if (field.fieldType === "signature" && field.signatureKey) {
      const bytes = await readImage(field.signatureKey);
      const image = bytes[0] === 0x89 ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      const size = image.scaleToFit(maxW, maxH);
      page.drawImage(image, { x, y: top - size.height, ...size });
    } else if(field.fieldType==="text"&&field.label==="Checkbox"&&["Yes","No"].includes(field.value)){
      const size=Math.min(14,maxW,maxH),y=top-size;
      page.drawRectangle({x,y,width:size,height:size,borderColor:ink,borderWidth:.8});
      if(field.value==="Yes"){
        page.drawLine({start:{x:x+size*.2,y:y+size*.52},end:{x:x+size*.42,y:y+size*.25},thickness:1.1,color:ink});
        page.drawLine({start:{x:x+size*.42,y:y+size*.25},end:{x:x+size*.82,y:y+size*.78},thickness:1.1,color:ink});
      }
    } else {
      const font = field.fieldType === "signature" ? italic : normal;
      const text = field.value.slice(0, 4000).replace(/[\r\n]+/g," ");
      const size = Math.max(5, Math.min(field.fieldType === "signature" ? 60 : 11, maxH - 2, maxW / Math.max(1, pdfTextWidth(text,font,1))));
      drawPdfText(page,text, { x, y: top - size - 2, size, font, color: ink, maxWidth: maxW, align:"start" });
    }
  }
  // Append a designed audit record without altering the source page layout.
  const records:ReturnType<PDFDocument["addPage"]>[]=[];
  let record=pdf.addPage([paper.width,paper.height]), y=paper.top;
  records.push(record);pageChrome(record,fonts,"ELECTRONIC SIGNATURE RECORD");
  const next=()=>{record=pdf.addPage([paper.width,paper.height]);records.push(record);pageChrome(record,fonts,"ELECTRONIC SIGNATURE RECORD  /  CONTINUED");y=paper.top;};
  const ensure=(height:number)=>{if(y-height<paper.bottom)next()};
  const line=(value:string,size=10.5,font=fonts.regular,color=palette.ink,x=paper.left,maxWidth=paper.right-x)=>{
    const parts=wrapPdf(value,font,size,maxWidth),direction=pdfTextDirection(value);
    for(const part of parts){ensure(size+7);drawPdfText(record,part,{x,y:y-size,font,color,size,maxWidth,align:"start",direction});y-=size+7}
  };
  line("Electronic signature record",29,fonts.display,palette.navy);y-=14;
  record.drawRectangle({x:paper.left,y:y-27,width:paper.right-paper.left,height:27,color:palette.tint});
  drawPdfText(record,"AGREEMENT COMPLETION", {x:paper.left+12,y:y-17,font:fonts.bold,size:9,color:palette.blue});y-=40;
  line("DOCUMENT",8.5,fonts.bold,palette.muted);line(title,14,fonts.bold,palette.navy);y-=10;
  line("COMPLETED (UTC)",8.5,fonts.bold,palette.muted);line(new Date().toISOString(),11);y-=16;
  ensure(80);record.drawLine({start:{x:paper.left,y},end:{x:paper.right,y},color:palette.line,thickness:.8});y-=15;
  line("Signers",17,fonts.display,palette.navy);y-=8;
  for(let i=0;i<signers.length;i++){const signer=signers[i];
    ensure(90);
    line(`SIGNER ${String(i+1).padStart(2,"0")}`,8.5,fonts.bold,palette.blue);
    line(signer.name,12,fonts.bold);line(signer.email);
    line("Signed (UTC): "+(signer.signedAt?.toISOString()??"unknown"),10,fonts.regular,palette.muted);y-=9;
    record.drawLine({start:{x:paper.left,y},end:{x:paper.right,y},color:palette.line,thickness:.6});y-=14;
  }
  ensure(70);y-=8;
  line("ABOUT THIS RECORD",8.5,fonts.bold,palette.muted);
  line("This record documents electronic signatures; it is not a cryptographic PDF certificate.",10,fonts.regular,palette.muted);
  records.forEach((p,i)=>pageFooter(p,fonts,i+1,records.length,"SIGNATURE RECORD"));
  return Buffer.from(await pdf.save());
}
