import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const component = readFileSync(new URL("../client/src/pages/LandingPage.tsx", import.meta.url), "utf8");
const stylesheet = readFileSync(new URL("../client/src/pages/landing-redesign.css", import.meta.url), "utf8");
describe("FlowDocs marketing homepage", () => {
  it("preserves guided intake, protected sign-in, and the existing plan price", () => {
    expect(component).toContain('setLocation("/start?intent="+encodeURIComponent(intent))');
    expect(component).toContain('startLogin("/dashboard")');
    expect(component).toContain('$12');
    expect(component).toContain('billing.data?"/upgrade":"/start"');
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
