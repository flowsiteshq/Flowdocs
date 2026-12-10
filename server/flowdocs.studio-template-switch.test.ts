import { describe, expect, it } from "vitest";
import { studioTemplateFields, templateReplacementNeedsConfirmation as needsConfirmation } from "../shared/studioEditorState";
import { STUDIO_TEMPLATES } from "../shared/studioTemplates";

const [blank, service, proposal] = STUDIO_TEMPLATES.map(studioTemplateFields);

describe("Document Studio template switching", () => {
  it("allows browsing all untouched starter templates without interruptions", () => {
    for (const starting of STUDIO_TEMPLATES.map(studioTemplateFields)) {
      for (const next of STUDIO_TEMPLATES.map(studioTemplateFields)) {
        expect(needsConfirmation(starting, starting, next)).toBe(false);
      }
    }
    expect(blank).toEqual({ title: "", body: "" });
  });
  it("protects custom body and title edits, even from a blank starter", () => {
    expect(needsConfirmation({ ...service, body: service.body + "\nCustom terms" }, service, proposal)).toBe(true);
    expect(needsConfirmation({ ...service, title: "My custom title" }, service, proposal)).toBe(true);
    expect(needsConfirmation({ ...blank, title: "My new document" }, blank, service)).toBe(true);
    expect(needsConfirmation({ ...blank, body: "Imported content" }, blank, service)).toBe(true);
    expect(needsConfirmation({ title: "Agreement draft", body: "Kai-generated draft" }, blank, service)).toBe(true);
  });
  it("does not warn when edits were reverted or the requested contents are already present", () => {
    expect(needsConfirmation(service, service, proposal)).toBe(false);
    expect(needsConfirmation(proposal, service, proposal)).toBe(false);
  });
  it("allows replacing the display of a saved draft but protects subsequent edits", () => {
    const saved = { title: "Previously saved", body: "Saved agreement" };
    expect(needsConfirmation(saved, saved, service)).toBe(false);
    expect(needsConfirmation({ ...saved, body: "Updated agreement" }, saved, service)).toBe(true);
  });
});
