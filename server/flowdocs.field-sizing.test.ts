import {describe,it,expect} from "vitest";
import {fieldPercentSize,isFieldGeometryInBounds,moveFieldGeometry,normalizeFieldGeometry,pdfFieldBox,resizeFieldGeometry} from "../shared/fieldGeometry";
describe("Signature field sizing",()=>{
  const field={x:20,y:40,width:180,height:60};
  it("stores width and height on the established reference grid",()=>{
    expect(fieldPercentSize(field)).toEqual({width:30,height:7.5});
    expect(resizeFieldGeometry(field,250,90)).toEqual({x:20,y:40,width:250,height:90});
    expect(isFieldGeometryInBounds(resizeFieldGeometry(field,250,90))).toBe(true);
  });
  it("preserves position while resizing and clamps to edges",()=>{
    expect(resizeFieldGeometry(field,1000,1000)).toEqual({x:20,y:40,width:480,height:480});
    expect(resizeFieldGeometry(field,1,1)).toEqual({x:20,y:40,width:30,height:16});
    expect(moveFieldGeometry(field,100,100)).toEqual({x:70,y:92,width:180,height:60});
  });
  it("preserves the page-relative geometry across different PDF page sizes",()=>{
    expect(pdfFieldBox(field,600,800)).toEqual({x:120,top:480,width:180,height:60});
    expect(pdfFieldBox(field,1200,1600)).toEqual({x:240,top:960,width:360,height:120});
    expect(pdfFieldBox(field,800,600)).toEqual({x:160,top:360,width:240,height:45});
  });
  it("corrects legacy out-of-bounds fields in the editor; rejects invalid new saves",()=>{
    const invalid={x:90,y:99,width:180,height:60};
    expect(isFieldGeometryInBounds(invalid)).toBe(false);
    expect(isFieldGeometryInBounds(normalizeFieldGeometry(invalid))).toBe(true);
    expect(pdfFieldBox(invalid,600,800).width).toBe(60);
  });
});
