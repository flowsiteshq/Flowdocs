import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const component = readFileSync(new URL("../client/src/pages/LandingPage.tsx", import.meta.url), "utf8");
const stylesheet = readFileSync(new URL("../client/src/pages/landing-redesign.css", import.meta.url), "utf8");
describe("FlowDocs marketing homepage", () => {
  it("preserves guided intake and protected sign-in, with pricing on its dedicated page", () => {
    expect(component).toContain('setLocation("/start?intent="+encodeURIComponent(intent))');
    expect(component).toContain('startLogin("/dashboard")');
    expect(component).not.toContain('PricingPlans');
    expect(component).not.toContain('id="pricing"');
    expect(component).toContain('href="/pricing">Pricing');
    expect(component).toContain('href="/kai?voice=1"');
    expect(component).toContain('href="/platform"');
    expect(component).toContain('href="/solutions/industries"');
    expect(component).toContain('href:"/resources/document-templates"');
    expect(component).not.toContain('fd-industry-grid');
    expect(component).not.toContain('fd-template-library-grid');
    expect(component).not.toContain('fd-workflow-grid');
    expect(component).not.toContain('fd-home-faq');
  });
  it("provides accessible controls and reduced motion for the signing demonstration", () => {
    expect(component).toContain("Pause signing animation");
    expect(component).toContain("Replay signing animation");
    expect(stylesheet).toContain("prefers-reduced-motion: reduce");
    expect(stylesheet).toContain("animation-play-state: paused");
    expect(stylesheet).toContain("@keyframes fd-ink-first");
    expect(stylesheet).toContain("@keyframes fd-ink-second");
    expect(stylesheet).toContain("@keyframes fd-completed");
  });
});
