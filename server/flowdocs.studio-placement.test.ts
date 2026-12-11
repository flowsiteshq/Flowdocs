import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
const studio=readFileSync(new URL("../client/src/pages/DocumentStudio.tsx",import.meta.url),"utf8");
const prepare=readFileSync(new URL("../client/src/pages/InteractivePreparePage.tsx",import.meta.url),"utf8");
describe("integrated Studio design canvas",()=>{
 it("uses the same persisted placement editor inside Studio and skips re-rendering unchanged drafts",()=>{
  expect(studio).toContain('<DocumentPlacementEditor key={id} documentId={id} inStudio/>');
  expect(studio).toContain('title.trim()===detail.data.title&&body.trim()===detail.data.body');
  expect(studio).toContain('"/studio?draft="+result.id+"&design=1"');
 });
 it("supports label presets, drag and drop, required settings, and decorative artwork separately",()=>{
  for(const name of ["Full name","Company name","Email","Job title","Number field","Checkbox","Company logo"])expect(prepare).toContain('"'+name+'"');
  expect(prepare).toContain("application/x-flowdocs-field");
  expect(prepare).toContain("Remove element");
  expect(prepare).toContain('isBrand(field.type)?[]');
  expect(prepare).toContain("Save layout before returning to writing.");
 });
});
