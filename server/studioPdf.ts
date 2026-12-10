import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function buildStudioPdf(title:string, body:string) {
  const pdf=await PDFDocument.create();
  const regular=await pdf.embedFont(StandardFonts.Helvetica);
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const width=612,height=792,margin=58, usable=width-2*margin;
  let page=pdf.addPage([width,height]), y=height-margin;
  const ink=rgb(.08,.13,.22),blue=rgb(.09,.31,.62);
  function newPage(){page=pdf.addPage([width,height]);y=height-margin}
  function print(text:string,size:number,strong:boolean,spacing:number,color=ink){
    const font=strong?bold:regular;
    const normalized=text.replace(/\t/g,"    ").replace(/[\u00a0\u202f]/g," ").replace(/\u2011/g,"-").replace(/\u2212/g,"-");
    const output:string[]=[];
    let line="";
    for(const word of normalized.split(/ +/)){
      const candidate=line?line+" "+word:word;
      if(font.widthOfTextAtSize(candidate,size)<=usable){line=candidate;continue}
      if(line){output.push(line);line=""}
      for(const char of word){if(font.widthOfTextAtSize(line+char,size)>usable){output.push(line);line=""}line+=char}
    }
    if(line||!output.length)output.push(line);
    for(const part of output){if(y-spacing<margin)newPage();if(part)page.drawText(part,{x:margin,y:y-size,size,font,color});y-=spacing}
  }
  try{
    print(title,24,true,31,blue);y-=16;
    for(const line of body.replace(/\r\n?/g,"\n").split("\n")){
      if(!line.trim()){y-=8;continue}
      const heading=line.match(/^#{1,3}\s+(.+)$/);
      if(heading){y-=7;print(heading[1],15,true,22,blue)}
      else print(line.replace(/^[-*]\s+/,"• "),11,false,16);
      if(pdf.getPageCount()>100)throw new Error("Document exceeds 100 pages.");
    }
    const pages=pdf.getPages();pages.forEach((p,i)=>{p.drawText(`${i+1} / ${pages.length}`,{x:width-margin-45,y:27,font:regular,size:9,color:rgb(.45,.5,.58)})});
    pdf.setTitle(title);
    return {bytes:await pdf.save(),pageCount:pages.length};
  }catch(e){if(e instanceof Error&&e.message.includes("WinAnsi"))throw new Error("This PDF font does not support some characters in the text. Replace unsupported characters before exporting.");throw e}
}
