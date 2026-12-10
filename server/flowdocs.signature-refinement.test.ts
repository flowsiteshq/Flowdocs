import {describe,it,expect} from "vitest";
import {hasSignatureInk,refineSignatureStrokes,signaturePoint,signatureInk,signaturePen,signatureStyle,SIGNATURE_STYLES,SIGNATURE_INKS,SIGNATURE_PENS,type SignatureStroke} from "../shared/signatureStrokes";

describe("Signer-controlled signature refinement",()=>{
  it("maps pointer positions correctly on a resized drawing surface",()=>{
    expect(signaturePoint(170,80,{left:10,top:10,width:320,height:140})).toEqual({x:160,y:70});
    expect(signaturePoint(90,45,{left:10,top:10,width:160,height:70})).toEqual({x:160,y:70});
    expect(signaturePoint(-1,181,{left:10,top:10,width:160,height:70})).toEqual({x:0,y:140});
  });
  it("keeps the pen lifts, endpoints, corners and point count; never creates extra strokes",()=>{
    const original:SignatureStroke[]=[[{x:1,y:1},{x:10,y:2},{x:20,y:1}],[{x:30,y:30},{x:40,y:30},{x:40,y:40}],[{x:55,y:60}]];
    const smoothed=refineSignatureStrokes(original);
    expect(smoothed.length).toBe(original.length);
    original.forEach((stroke,i)=>{
      expect(smoothed[i].length).toBe(stroke.length);
      expect(smoothed[i][0]).toEqual(stroke[0]);
      expect(smoothed[i].at(-1)).toEqual(stroke.at(-1));
      stroke.forEach((point,j)=>expect(Math.hypot(point.x-smoothed[i][j].x,point.y-smoothed[i][j].y)).toBeLessThanOrEqual(1.250001));
    });
    expect(smoothed[0][1].y).toBeLessThan(2);
    expect(smoothed[1][1]).toEqual(original[1][1]);
    expect(original[0][1].y).toBe(2);
  });
  it("requires actual captured movement, not an empty canvas or click",()=>{
    expect(hasSignatureInk([])).toBe(false);
    expect(hasSignatureInk([[{x:1,y:1}]])).toBe(false);
    expect(hasSignatureInk([[{x:1,y:1},{x:4,y:3}]])).toBe(true);
  });
});

 describe("Signature Studio presets",()=>{
 it("offers distinct style, ink and thickness choices with safe defaults",()=>{
 expect(new Set(SIGNATURE_STYLES.map(x=>x.id)).size).toBe(4);
 expect(new Set(SIGNATURE_INKS.map(x=>x.color)).size).toBe(3);
 expect(SIGNATURE_PENS.map(x=>x.width)).toEqual([1.5,2.3,3.5]);
 expect(signatureInk("blue").color).toBe("#16458c");
 expect(signaturePen("bold").width).toBe(3.5);
 expect(signatureStyle("classic").family).toContain("Georgia");
 });
 });
