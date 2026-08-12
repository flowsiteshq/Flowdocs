import { describe, expect, it } from "vitest";
import { PRIMARY_SUBJECT_ROUTES, SUBJECT_ROUTES } from "../shared/subjectRoutes";

describe("Flowdocs dedicated subject routes", () => {
  it("assigns every public platform subject its own page", () => {
    expect([SUBJECT_ROUTES.platform, SUBJECT_ROUTES.workflow, SUBJECT_ROUTES.security, SUBJECT_ROUTES.resources]).toEqual(["/platform", "/workflow", "/security", "/resources"]);
  });

  it("assigns every workspace subject its own page", () => {
    expect([SUBJECT_ROUTES.dashboard, SUBJECT_ROUTES.documents, SUBJECT_ROUTES.templates, SUBJECT_ROUTES.contacts, SUBJECT_ROUTES.team, SUBJECT_ROUTES.settings, SUBJECT_ROUTES.help, SUBJECT_ROUTES.notifications, SUBJECT_ROUTES.activity]).toEqual(["/dashboard", "/documents", "/templates", "/contacts", "/team", "/settings", "/help", "/notifications", "/activity"]);
  });

  it("assigns each public policy and support subject its own page", () => {
    expect([SUBJECT_ROUTES.terms, SUBJECT_ROUTES.privacy, SUBJECT_ROUTES.support]).toEqual(["/terms", "/privacy", "/support"]);
  });

  it("does not reuse a route between primary subjects", () => {
    expect(new Set(PRIMARY_SUBJECT_ROUTES).size).toBe(PRIMARY_SUBJECT_ROUTES.length);
  });
});
