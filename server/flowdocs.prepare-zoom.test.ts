import {describe,it,expect} from "vitest";
import {preparePageWidth,prepareZoomPercent,stepPrepareZoom} from "../shared/prepareZoom";
import {fieldPercentSize,moveFieldGeometry} from "../shared/fieldGeometry";

describe("document preparation zoom",()=>{
 it("fits width or the entire page and uses the actual PDF dimensions",()=>{
  expect(preparePageWidth("fit",612,792,900,700)).toBe(900);
  expect(preparePageWidth("page",612,792,900,700)).toBeCloseTo(700*612/792);
  expect(preparePageWidth(150,612,792,900,700)).toBe(918);
  expect(prepareZoomPercent(918,612)).toBe(150);
 });
 it("steps cleanly and enforces manual zoom limits",()=>{
  expect(stepPrepareZoom(88,1)).toBe(100);
  expect(stepPrepareZoom(88,-1)).toBe(75);
  expect(stepPrepareZoom(300,1)).toBe(300);
  expect(stepPrepareZoom(25,-1)).toBe(25);
 });
 it("scales drag movement and field dimensions proportionally",()=>{
  const f={x:20,y:20,width:120,height:60};
  const sizes=[300,600,1200].map(w=>({x:fieldPercentSize(f).width*w/100,geometry:moveFieldGeometry(f,(w*.1)/w*100,0)}));
  expect(sizes.map(s=>s.x)).toEqual([60,120,240]);
  expect(sizes.map(s=>s.geometry.x)).toEqual([30,30,30]);
 });
});
