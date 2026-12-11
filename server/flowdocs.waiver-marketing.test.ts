import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
const page=readFileSync(new URL("../client/src/pages/LandingPage.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../client/src/pages/landing-redesign.css",import.meta.url),"utf8");
describe("waiver marketing",()=>{
  it("includes a public waiver navigation link, use cases and available signing workflows",()=>{
    expect(page).toContain('href="/#waivers"');
    expect(page).toContain('id="waivers"');
    expect(page).not.toContain("COMING SOON");
    expect(page).toContain('className="fd-waiver-cta" href="/waivers"');
    for(const text of ["FLOWDOCS WAIVERS","Trampoline parks","Roller skating rinks","Adventure & climbing centers","Tablet & online signing","Waiver records","Waiver validity & renewals","Create a waiver"]) expect(page).toContain(text);
  });
  it("uses an optimized local image and responsive layout",()=>{
    const asset=new URL("../client/public/industry-images/recreation-waivers.webp",import.meta.url);
    expect(readFileSync(asset).subarray(8,12).toString()).toBe("WEBP");
    expect(statSync(asset).size).toBeLessThan(300000);
    expect(css).toContain("/industry-images/recreation-waivers.webp");
    expect(css).toContain(".fd-home a.fd-waiver-cta{");
    expect(css).toMatch(/\.fd-home a\.fd-waiver-cta\{[^}]*color:#122c5b;background:#fff/);
    expect(css).toContain(".fd-waiver-grid{grid-template-columns:1fr}");
  });
});
