// Read only the main document XML from a bounded DOCX ZIP. No external resources,
// macros, HTML rendering, executable content or embedded objects are processed.
export async function importWordText(file:File) {
  if(file.size>10_000_000||!file.name.toLowerCase().endsWith(".docx"))throw new Error("Choose a .docx file smaller than 10 MB.");
  const bytes=new Uint8Array(await file.arrayBuffer()), view=new DataView(bytes.buffer);
  let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(view.getUint32(i,true)===0x06054b50&&i+22+view.getUint16(i+20,true)===bytes.length){end=i;break}}
  if(end<0)throw new Error("Invalid Word document.");
  if(view.getUint16(end+4,true)||view.getUint16(end+6,true))throw new Error("Multi-part Word archives are unsupported.");
  const entries=view.getUint16(end+10,true), centralSize=view.getUint32(end+12,true), start=view.getUint32(end+16,true);
  if(entries>2000||start+centralSize>end)throw new Error("Invalid Word archive.");
  let offset=start;
  for(let i=0;i<entries;i++){
    if(offset+46>end||view.getUint32(offset,true)!==0x02014b50)throw new Error("Invalid Word archive.");
    const method=view.getUint16(offset+10,true), flags=view.getUint16(offset+8,true), compressed=view.getUint32(offset+20,true), length=view.getUint32(offset+24,true),nameLength=view.getUint16(offset+28,true),extra=view.getUint16(offset+30,true),comment=view.getUint16(offset+32,true),local=view.getUint32(offset+42,true);
    if(offset+46+nameLength+extra+comment>end)throw new Error("Invalid Word archive.");
    const name=new TextDecoder().decode(bytes.subarray(offset+46,offset+46+nameLength));offset+=46+nameLength+extra+comment;
    if(name!=="word/document.xml")continue;
    if(flags&1||length>2_000_000||compressed>bytes.length||local+30>start||view.getUint32(local,true)!==0x04034b50)throw new Error("Encrypted or oversized Word files are unsupported.");
    const dataStart=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
    if(dataStart+compressed>start)throw new Error("Invalid Word document.");
    let xml:string;
    if(method===0){if(compressed!==length)throw new Error("Invalid Word document.");xml=new TextDecoder().decode(bytes.subarray(dataStart,dataStart+compressed));}
    else if(method===8){
      const reader=new Blob([bytes.slice(dataStart,dataStart+compressed)]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const decoder=new TextDecoder();let total=0;xml="";
      try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>length||total>2_000_000)throw new Error("Word document exceeds import limit.");xml+=decoder.decode(value,{stream:true})}xml+=decoder.decode();if(total!==length)throw new Error("Invalid Word document.");}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
    }else throw new Error("Unsupported Word compression.");
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error("Unsupported document markup.");
    const doc=new DOMParser().parseFromString(xml,"application/xml");
    if(doc.querySelector("parsererror"))throw new Error("Invalid Word document text.");
    const ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const paragraphs=Array.from(doc.getElementsByTagNameNS(ns,"p")).map(p=>{
      const text=Array.from(p.getElementsByTagNameNS(ns,"t")).map(t=>t.textContent??"").join("");
      const style=p.getElementsByTagNameNS(ns,"pStyle")[0]?.getAttributeNS(ns,"val")??"";
      return /^Heading[1-3]$/i.test(style)&&text?"## "+text:text;
    }).join("\n").trim();
    if(!paragraphs||paragraphs.length>60000)throw new Error("The document is empty or exceeds 60,000 characters.");
    return paragraphs;
  }
  throw new Error("No editable Word text found.");
}
