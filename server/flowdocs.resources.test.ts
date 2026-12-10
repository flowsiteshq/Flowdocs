import { describe,it,expect } from "vitest";
import { filterGuides,resourceGuides,resourceCategories } from "../client/src/pages/resourceGuides";
describe("FlowDocs resources",()=>{
 it("includes actionable guides in every topic",()=>{for(const category of resourceCategories.slice(1))expect(filterGuides("",category).length).toBeGreaterThan(0);expect(new Set(resourceGuides.map(g=>g.id)).size).toBe(resourceGuides.length);for(const guide of resourceGuides){expect(guide.steps.length).toBeGreaterThanOrEqual(3);expect(guide.link.href).toMatch(/^\//)}});
 it("filters searches case-insensitively across content",()=>{expect(filterGuides("  KAI  ","All guides").some(g=>g.id==="kai-draft")).toBe(true);expect(filterGuides("cancel","Billing & account").map(g=>g.id)).toContain("billing");expect(filterGuides("nonsense-no-match","All guides")).toEqual([])});
 it("combines search and topic filters",()=>{expect(filterGuides("document","Documents & signing").every(g=>g.category==="Documents & signing")).toBe(true);expect(filterGuides("","All guides")).toHaveLength(resourceGuides.length)});
});
