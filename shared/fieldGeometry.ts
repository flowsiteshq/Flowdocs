// Preserve the existing stored coordinate convention: x/y are percentages,
// while width/height are units on a 600 x 800 reference page.
export const FIELD_PAGE_WIDTH = 600;
export const FIELD_PAGE_HEIGHT = 800;
export const MIN_FIELD_WIDTH = 30;
export const MIN_FIELD_HEIGHT = 16;
export type FieldGeometry = {x:number;y:number;width:number;height:number};
const clamp = (value:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(value)));
export function normalizeFieldGeometry(field:FieldGeometry):FieldGeometry {
  const width=clamp(field.width,MIN_FIELD_WIDTH,FIELD_PAGE_WIDTH);
  const height=clamp(field.height,MIN_FIELD_HEIGHT,FIELD_PAGE_HEIGHT);
  return {width,height,x:clamp(field.x,0,Math.floor(100-100*width/FIELD_PAGE_WIDTH)),y:clamp(field.y,0,Math.floor(100-100*height/FIELD_PAGE_HEIGHT))};
}
export function moveFieldGeometry(field:FieldGeometry,dx:number,dy:number):FieldGeometry {
  return normalizeFieldGeometry({...field,x:field.x+dx,y:field.y+dy});
}
export function resizeFieldGeometry(field:FieldGeometry,width:number,height:number):FieldGeometry {
  const initial=normalizeFieldGeometry(field);
  return {...initial,width:clamp(width,MIN_FIELD_WIDTH,Math.floor(FIELD_PAGE_WIDTH*(100-initial.x)/100)),height:clamp(height,MIN_FIELD_HEIGHT,Math.floor(FIELD_PAGE_HEIGHT*(100-initial.y)/100))};
}
export function fieldPercentSize(field:FieldGeometry) {
  return {width:field.width/FIELD_PAGE_WIDTH*100,height:field.height/FIELD_PAGE_HEIGHT*100};
}
export function isFieldGeometryInBounds(field:FieldGeometry) {
  return Number.isInteger(field.x)&&Number.isInteger(field.y)&&Number.isInteger(field.width)&&Number.isInteger(field.height)&&field.x>=0&&field.y>=0&&field.width>0&&field.height>0&&field.x*FIELD_PAGE_WIDTH/100+field.width<=FIELD_PAGE_WIDTH+1e-7&&field.y*FIELD_PAGE_HEIGHT/100+field.height<=FIELD_PAGE_HEIGHT+1e-7;
}
export function pdfFieldBox(field:FieldGeometry,pageWidth:number,pageHeight:number) {
  // Legacy geometry is clamped when rendered, not silently migrated in the database.
  const x=Math.max(0,Math.min(pageWidth,field.x*pageWidth/100));
  const top=Math.max(0,Math.min(pageHeight,pageHeight*(1-field.y/100)));
  return {x,top,width:Math.max(0,Math.min(pageWidth-x,field.width/FIELD_PAGE_WIDTH*pageWidth)),height:Math.max(0,Math.min(top,field.height/FIELD_PAGE_HEIGHT*pageHeight))};
}
