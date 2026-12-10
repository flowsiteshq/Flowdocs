import {describe,it,expect} from "vitest";
import {existsSync,readFileSync} from "node:fs";
import {SIGNATURE_GALLERY} from "../shared/signatureGallery";
import {defaultSignatureFinish,finishSignatureStrokes,taperedStrokeWidth} from "../shared/signatureFinish";
describe("signature style gallery",()=>{
  it("has 25 different packaged, licensed font families",()=>{
    expect(SIGNATURE_GALLERY).toHaveLength(25);
    expect(new Set(SIGNATURE_GALLERY.map(s=>s.family)).size).toBe(25);
    const imports=readFileSync(new URL("../client/src/lib/signatureFonts.ts",import.meta.url),"utf8");
    for(const style of SIGNATURE_GALLERY){
      expect(imports).toContain("@fontsource/"+style.id+"/latin-400.css");
      expect(existsSync(new URL("../node_modules/@fontsource/"+style.id+"/LICENSE",import.meta.url))).toBe(true);
    }
  });
});
describe("signer-owned finishing tools",()=>{
  const strokes=[[{x:20,y:40},{x:50,y:60},{x:80,y:50},{x:110,y:40},{x:140,y:50}],[{x:180,y:45},{x:205,y:70}]];
  it("never mutates or adds original pen strokes",()=>{
    const copy=JSON.parse(JSON.stringify(strokes));
    const output=finishSignatureStrokes(strokes,{...defaultSignatureFinish,slant:10,stretch:110},[{stroke:0,position:50,dx:7,dy:-12}]);
    expect(strokes).toEqual(copy);
    expect(output.map(s=>s.length)).toEqual(strokes.map(s=>s.length));
  });
  it("nudges the selected area only and keeps unmodified strokes intact",()=>{
    const unchanged={...defaultSignatureFinish,smooth:0,slant:0,stretch:100};
    const output=finishSignatureStrokes(strokes,unchanged,[{stroke:0,position:50,dx:10,dy:-10}]);
    expect(output[1]).toEqual(strokes[1]);expect(output[0][0]).toEqual(strokes[0][0]);expect(output[0][2].x).toBeGreaterThan(strokes[0][2].x);
    expect(output[0][2].y).toBeLessThan(strokes[0][2].y);
  });
  it("feathers stroke ends while preserving positive width",()=>{
    expect(taperedStrokeWidth(2,0,100,0,100)).toBeGreaterThan(0);
    expect(taperedStrokeWidth(2,0,100,0,100)).toBeLessThan(taperedStrokeWidth(2,.5,100,0,100));
    expect(taperedStrokeWidth(2,.5,0,0,100)).toBe(2);
  });
});
