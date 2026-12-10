// Local-only utilities: no document or invoice input is sent to a server.
(() => {
 const form = document.getElementById("invoice-form");
 if (form) {
  const items=document.getElementById("invoice-items");
  const currency=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
  const cents=v=>Math.round(Math.max(0,Number(v)||0)*100);
  const getRows=()=>[...items.querySelectorAll(".ml-invoice-row")].map(row=>({description:row.querySelector('[name=description]').value,quantity:Math.max(0,Math.trunc(Number(row.querySelector('[name=quantity]').value)||0)),price:cents(row.querySelector('[name=price]').value)}));
  const getTotals=()=>{const rows=getRows();const subtotal=rows.reduce((sum,r)=>sum+r.quantity*r.price,0);const tax=cents(form.elements.tax.value),shipping=cents(form.elements.shipping.value);return {rows,subtotal,tax,shipping,total:subtotal+tax+shipping};};
  const update=()=>{document.getElementById("invoice-total").textContent=currency.format(getTotals().total/100);};
  form.addEventListener("input",update);
  document.getElementById("invoice-add").addEventListener("click",()=>{if(items.children.length>=50)return;const row=items.firstElementChild.cloneNode(true);row.querySelector('[name=description]').value="";row.querySelector('[name=quantity]').value="1";row.querySelector('[name=price]').value="0.00";items.append(row);row.querySelector("input").focus();update();});
  items.addEventListener("click",e=>{const button=e.target.closest("[data-remove-item]");if(button&&items.children.length>1){button.closest(".ml-invoice-row").remove();update();}});
  const printArea=document.getElementById("invoice-print");
  form.addEventListener("submit",e=>{
   e.preventDefault();if(!form.reportValidity())return;
   const data=getTotals();printArea.replaceChildren();printArea.className="ml-invoice-print";
   const add=(parent,tag,text)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el};
   add(printArea,"h1","Invoice "+form.elements.reference.value);add(printArea,"p","From: "+form.elements.business.value);add(printArea,"p","Bill to: "+form.elements.customer.value);if(form.elements.due.value)add(printArea,"p","Due: "+form.elements.due.value);
   const table=add(printArea,"table","");const tr=add(table,"tr","");["Description","Quantity","Unit price","Amount"].forEach(v=>add(tr,"th",v));for(const r of data.rows){const row=add(table,"tr","");[r.description,String(r.quantity),currency.format(r.price/100),currency.format(r.price*r.quantity/100)].forEach(v=>add(row,"td",v));}
   add(printArea,"p","Subtotal: "+currency.format(data.subtotal/100));add(printArea,"p","Tax: "+currency.format(data.tax/100));add(printArea,"p","Other charges: "+currency.format(data.shipping/100));add(printArea,"h2","Amount due: "+currency.format(data.total/100));if(form.elements.notes.value)add(printArea,"p",form.elements.notes.value);
   printArea.hidden=false;window.print();printArea.hidden=true;
  });
  update();
 }
 const name=document.getElementById("signature-name");
 if(name){
  const canvas=document.getElementById("signature-preview"),ctx=canvas.getContext("2d"),style=document.getElementById("signature-style"),color=document.getElementById("signature-color"),download=document.getElementById("signature-download");
  const draw=()=>{const value=name.value.trim();ctx.clearRect(0,0,canvas.width,canvas.height);download.disabled=!value;if(!value)return;const family=({script:'"Flow Allura", cursive',italic:'"Flow Caveat", cursive',bold:'"Flow Kaushan", cursive'})[style.value];let size=150;ctx.font=size+"px "+family;while(ctx.measureText(value).width>canvas.width-70&&size>10){size-=3;ctx.font=size+"px "+family;}ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=color.value;ctx.fillText(value,canvas.width/2,canvas.height/2);};
  const refresh=()=>{draw();if(document.fonts){download.disabled=true;const current=style.value;document.fonts.load('150px '+({script:'"Flow Allura"',italic:'"Flow Caveat"',bold:'"Flow Kaushan"'})[current],name.value||"Signature").then(()=>{if(style.value===current)draw()}).catch(()=>draw());}};[name,style,color].forEach(el=>el.addEventListener("input",refresh));download.addEventListener("click",()=>{if(!name.value.trim())return;canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="flowdocs-signature.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},"image/png");});refresh();
 }
})();
