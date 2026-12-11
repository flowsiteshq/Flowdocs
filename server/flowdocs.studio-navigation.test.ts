import { readFileSync } from "node:fs";
import { describe, expect,it } from "vitest";
const shell=readFileSync(new URL("../client/src/components/FlowdocsShell.tsx",import.meta.url),"utf8");
const app=readFileSync(new URL("../client/src/App.tsx",import.meta.url),"utf8");
const studio=readFileSync(new URL("../client/src/pages/SignatureStudioPage.tsx",import.meta.url),"utf8");
describe("workspace design studios",()=>{
  it("has dedicated menu entries and authenticated routes",()=>{
    expect(shell).toContain('aria-label="Design Studio"');
    expect(shell).toContain('id="design-studio-submenu"');
    expect(shell).toContain('label: "Signature Studio", path: "/signature-studio"');
    expect(shell).toContain('label: "Brand & Seal Studio", path: "/settings/branding"');
    expect(app).toContain('<Route path="/signature-studio">{() => <AuthenticatedPage><SignatureStudioPage');
    expect(app).toContain('<Route path="/settings/branding">{() => <AuthenticatedPage><BrandCenter');
  });
  it("keeps design-only signature creation separate from signing and delivery",()=>{
    expect(studio).toContain("gallerySignatureImage");
    expect(studio).toContain("finishedSignatureImage(strokes.current,finish,edits");
    expect(studio).toContain("Download signature image");
    expect(studio).toContain("URL.createObjectURL(new Blob");
    expect(studio).not.toContain("trpc.signing");
    expect(studio).not.toContain("localStorage");
  });
});
