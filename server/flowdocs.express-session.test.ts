import { describe, expect, it } from "vitest";
import { expressFingerprint, readExpressSession, writeExpressSession, type ExpressSession } from "../client/src/lib/expressDraft";
import { workspaceDraftScope } from "../client/src/lib/workspaceSelection";

function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}
const session: ExpressSession = {
  prompt: "Create a fictional welcome letter.", category: "letter",
  draft: { title: "Welcome", body: "Welcome to Example Organization.", category: "letter", source: "ai", missingDetails: [], signerRoles: [], notice: null, elapsedMs: 200 },
  pendingRequest: { fingerprint: '["Create a fictional welcome letter.","letter"]', id: "12345678-1234-4234-8234-123456789012" },
};

describe("Express draft recovery", () => {
  it("retains the request ID and edits across reloads", () => {
    const saved = storage();
    expect(writeExpressSession(saved, 1, session)).toBe(true);
    expect(readExpressSession(saved, 1)).toMatchObject(session);
  });
  it("does not expose another account's draft", () => {
    const saved = storage(); writeExpressSession(saved, 1, session);
    expect(readExpressSession(saved, 2)).toBeNull();
  });
  it("separates personal, shared-workspace and other teammates' unfinished drafts", () => {
    const saved = storage();
    const shared = workspaceDraftScope({ id: 2, workspaceScopeId: 1 });
    writeExpressSession(saved, shared, session);
    expect(readExpressSession(saved, shared)).toMatchObject(session);
    expect(readExpressSession(saved, workspaceDraftScope({ id: 2, workspaceScopeId: 2 }))).toBeNull();
    expect(readExpressSession(saved, workspaceDraftScope({ id: 3, workspaceScopeId: 1 }))).toBeNull();
    expect(workspaceDraftScope({ id: 2, workspaceScopeId: 2 })).toBe(2);
  });
  it("rejects malformed renderable values instead of crashing the editor", () => {
    const saved = storage();
    for (const patch of [{ notice: {} }, { elapsedMs: "fast" }, { category: "auto" }, { signerRoles: [123] }]) {
      saved.setItem("flowdocs_express_1", JSON.stringify({ ...session, draft: { ...session.draft, ...patch } }));
      expect(readExpressSession(saved, 1)).toBeNull();
    }
  });
  it("reports blocked storage and tolerates corrupt JSON", () => {
    expect(writeExpressSession({ setItem: () => { throw new Error("Storage blocked"); } }, 1, session)).toBe(false);
    expect(readExpressSession({ getItem: () => "{" }, 1)).toBeNull();
  });
  it("compares the exact saved title and document text", () => {
    expect(expressFingerprint(" Welcome ", "Hello")).toBe(expressFingerprint("Welcome", " Hello "));
    expect(expressFingerprint("Welcome", "Hello")).not.toBe(expressFingerprint("Welcome", "Hello, again"));
  });
});
