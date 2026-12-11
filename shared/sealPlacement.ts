import { z } from "zod";
import { FIELD_PAGE_WIDTH, FIELD_PAGE_HEIGHT, isFieldGeometryInBounds, pdfFieldBox, type FieldGeometry } from "./fieldGeometry";
export const sealPlacementSchema=z.object({kind:z.enum(["seal","logo"]).optional(),page:z.number().int().positive(),x:z.number().int().nonnegative(),y:z.number().int().nonnegative(),width:z.number().int().positive(),height:z.number().int().positive()}).refine(isFieldGeometryInBounds,"Seal is outside the page.");
export type SealPlacement=z.infer<typeof sealPlacementSchema>;
export const sealPlacementsSchema=z.array(sealPlacementSchema).max(20);
export function sealSquareBox(field:FieldGeometry,pageWidth:number,pageHeight:number){
  const b=pdfFieldBox(field,pageWidth,pageHeight);
  const size=Math.min(b.width,b.height);
  return {x:b.x+(b.width-size)/2,top:b.top-(b.height-size)/2,size};
}
export function initialSealGeometry(pageWidth:number,pageHeight:number):FieldGeometry{
  const width=120,height=Math.round(width/FIELD_PAGE_WIDTH*pageWidth/pageHeight*FIELD_PAGE_HEIGHT);
  return {x:30,y:45,width,height:Math.max(16,Math.min(240,height))};
}
