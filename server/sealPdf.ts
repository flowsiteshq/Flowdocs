import { PDFDocument, degrees, rgb, type PDFPage, type PDFImage, type PDFFont } from "pdf-lib";
import { brandColors, curvedLetters, sealBorders, sealPath, sealYear, straightSealName, sealUsesCurvedText, type BrandKit } from "../shared/brandKit";
import { pdfFieldBox } from "../shared/fieldGeometry";
import { sealSquareBox, type SealPlacement } from "../shared/sealPlacement";
import { designFonts, normalizePdfText, drawPdfText, pdfTextWidth, type DesignFonts } from "./pdfDesign";

export async function embedSealLogo(pdf:PDFDocument,brand:BrandKit){
  if(!brand.logo||brand.sealCenter!=="logo")return undefined;
  const data=Buffer.from(brand.logo.split(",")[1],"base64");
  return brand.logo.startsWith("data:image/png;")?pdf.embedPng(data):pdf.embedJpg(data);
}
export function drawCompanySeal(page:PDFPage,brand:BrandKit,fonts:DesignFonts,logo:PDFImage|undefined,left:number,top:number,size:number){
  const hex=brandColors[brand.color],c=rgb(parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255);
  const scale=size/200,px=(v:number)=>left+v*scale,py=(v:number)=>top-v*scale;
  for(const border of sealBorders(brand))page.drawSvgPath(sealPath(border),{x:left,y:top,scale,borderColor:c,borderWidth:border.width});
  const centered=(value:string,x:number,baseline:number,size:number,font:PDFFont,rotation=0)=>{
    const n=normalizePdfText(value),w=pdfTextWidth(n,font,size*scale),angle=-rotation*Math.PI/180;
    if(n.trim())drawPdfText(page,n,{x:px(x)-Math.cos(angle)*w/2,y:py(baseline)-Math.sin(angle)*w/2,size:size*scale,font,color:c,rotate:degrees(-rotation)});
  };
  // Joined scripts must remain a whole shaped word; per-character arcs break Arabic joins.
  if(sealUsesCurvedText(brand)){
    for(const g of [...curvedLetters(brand.companyName),...curvedLetters(sealYear(brand),true)])centered(g.char,g.x,g.y,g.size,fonts.bold,g.rotation);
  }else{
    const names=straightSealName(brand.companyName),nameSize=Math.min(11,34/Math.max(names.length,1));
    names.forEach((name,i)=>centered(name,100,34+i*(nameSize+1),Math.min(nameSize,120/Math.max(name.length*.75,1)),fonts.bold));
    centered(sealYear(brand),100,166,10,fonts.bold);
  }
  if(brand.sealCenter==="logo"&&logo){
    const dimensions=logo.scaleToFit(70*scale,62*scale);
    page.drawImage(logo,{x:px(100)-dimensions.width/2,y:py(100)-dimensions.height/2,...dimensions});
  }else{
    const size=Math.min(brand.style==="stamp"?43:35,88/Math.max(brand.monogram.length*.75,1));
    centered(brand.monogram.toUpperCase(),100,100+size*.34,size,brand.style==="stamp"?fonts.bold:fonts.display);
  }
  if(brand.establishedYear)centered("COMPANY MARK",100,137,7,fonts.bold);
}
export function sealPageSupported(page:PDFPage){
  const crop=page.getCropBox(),size=page.getSize();
  return page.getRotation().angle%360===0&&crop.x===0&&crop.y===0&&crop.width===size.width&&crop.height===size.height;
}
export async function applyCompanySeals(source:Uint8Array,brand:BrandKit,placements:SealPlacement[]){
  const pdf=await PDFDocument.load(source),fonts=await designFonts(pdf,[brand.companyName,brand.monogram,sealYear(brand)].join("\n")),logo=await embedSealLogo(pdf,brand);
  const companyLogo=placements.some(p=>p.kind==="logo")&&brand.logo?await (brand.logo.startsWith("data:image/png;")?pdf.embedPng(Buffer.from(brand.logo.split(",")[1],"base64")):pdf.embedJpg(Buffer.from(brand.logo.split(",")[1],"base64"))):undefined;
  for(const placement of placements){
    if(placement.page>pdf.getPageCount())throw new Error("Seal page is unavailable.");
    const page=pdf.getPage(placement.page-1);
    if(!sealPageSupported(page))throw new Error("Company seals require an unrotated PDF page with a standard crop box.");
    const {width,height}=page.getSize(),box=sealSquareBox(placement,width,height);
    if(placement.kind==="logo"){
      if(!companyLogo)throw new Error("Upload a company logo in Brand Center first.");
      const rect=pdfFieldBox(placement,width,height),size=companyLogo.scaleToFit(rect.width,rect.height);
      page.drawImage(companyLogo,{x:rect.x+(rect.width-size.width)/2,y:rect.top-(rect.height+size.height)/2,...size});
    }else drawCompanySeal(page,brand,fonts,logo,box.x,box.top,box.size);
  }
  return Buffer.from(await pdf.save());
}
