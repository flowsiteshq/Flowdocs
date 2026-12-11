import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
const page=readFileSync(new URL("../client/src/pages/LandingPage.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../client/src/pages/landing-redesign.css",import.meta.url),"utf8");
describe("waiver launch preview",()=>{
  it("includes a public waiver navigation link, use cases and honest availability notice",()=>{
    expect(page).toContain('href="/#waivers"');
    expect(page).toContain('id="waivers"');
    for(const text of ["COMING SOON","Trampoline parks","Roller skating rinks","Adventure & climbing centers","Tablet & online signing","Instant waiver lookup","Expiration & renewals","not yet available"]) expect(page).toContain(text);
  });
  it("uses an optimized local image and responsive layout",()=>{
    const asset=new URL("../client/public/industry-images/recreation-waivers.webp",import.meta.url);
    expect(readFileSync(asset).subarray(8,12).toString()).toBe("WEBP");
    expect(statSync(asset).size).toBeLessThan(300000);
    expect(css).toContain("/industry-images/recreation-waivers.webp");
    expect(css).toContain(".fd-waiver-grid{grid-template-columns:1fr}");
  });
});
