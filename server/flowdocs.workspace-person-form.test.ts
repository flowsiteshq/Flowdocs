import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import WorkspacePersonForm, { validateWorkspacePersonForm } from "../client/src/components/WorkspacePersonForm";

const actions = { onCancel: () => {}, onSave: async () => {} };
describe("Workspace person forms", () => {
  it("normalizes contact data while guarding required fields and length", () => {
    expect(validateWorkspacePersonForm("contact", "  Jordan Taylor  ", " jordan@example.com ", " Example Co. ")).toEqual({ success: true, input: { name: "Jordan Taylor", email: "jordan@example.com", company: "Example Co." } });
    expect(validateWorkspacePersonForm("contact", "Jordan", "jordan@example.com", "  ")).toEqual({ success: true, input: { name: "Jordan", email: "jordan@example.com" } });
    expect(validateWorkspacePersonForm("contact", "  ", "invalid", "")).toMatchObject({ success: false, errors: { name: expect.any(String), email: expect.any(String) } });
    expect(validateWorkspacePersonForm("contact", "Jordan", "jordan@example.com", "a".repeat(256))).toMatchObject({ success: false, errors: { company: expect.any(String) } });
  });
  it("does not carry contact-only fields into team invitation requests", () => {
    expect(validateWorkspacePersonForm("team", "Jordan", "jordan@example.com", "Ignored")).toEqual({ success: true, input: { name: "Jordan", email: "jordan@example.com" } });
  });
  it("renders real labeled forms with save and cancel controls, and truthful pending status", () => {
    const contact = renderToStaticMarkup(createElement(WorkspacePersonForm, { ...actions, kind: "contact" }));
    expect(contact).toContain("Add a contact"); expect(contact).toContain("Full name"); expect(contact).toContain("Email address"); expect(contact).toContain("Company"); expect(contact).toContain("Save contact"); expect(contact).toContain("Cancel"); expect(contact).toContain("required");
    const team = renderToStaticMarkup(createElement(WorkspacePersonForm, { ...actions, kind: "team" }));
    expect(team).toContain("Invite a team member"); expect(team).toContain("Send invitation"); expect(team).toContain("expires in 7 days"); expect(team).toContain("matching verified Google account"); expect(team).toContain('value="member" selected=""'); expect(team).toContain("team access stay with the owner"); expect(team).not.toContain("Company or organization");
  });
});
