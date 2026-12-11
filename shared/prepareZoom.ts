export type PrepareZoom=number|"fit"|"page";
export const PREPARE_MIN_ZOOM=25;
export const PREPARE_MAX_ZOOM=300;
export const PREPARE_ZOOM_STEP=25;

export function preparePageWidth(zoom:PrepareZoom,pageWidth:number,pageHeight:number,availableWidth:number,availableHeight:number){
  const width=Math.max(1,availableWidth);
  const height=Math.max(1,availableHeight);
  if(zoom==="fit")return width;
  if(zoom==="page")return Math.min(width,height*pageWidth/pageHeight);
  return pageWidth*Math.max(PREPARE_MIN_ZOOM,Math.min(PREPARE_MAX_ZOOM,zoom))/100;
}
export function prepareZoomPercent(width:number,pageWidth:number){return Math.round(width/Math.max(1,pageWidth)*100)}
export function stepPrepareZoom(current:number,direction:1|-1){
  const next=direction===1?(Math.floor(current/PREPARE_ZOOM_STEP)+1)*PREPARE_ZOOM_STEP:(Math.ceil(current/PREPARE_ZOOM_STEP)-1)*PREPARE_ZOOM_STEP;
  return Math.max(PREPARE_MIN_ZOOM,Math.min(PREPARE_MAX_ZOOM,next));
}
