import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Admin Center workspace layout",()=>{
 const app=readFileSync(new URL("../client/src/App.tsx",import.meta.url),"utf8");
 const shell=readFileSync(new URL("../client/src/components/FlowdocsShell.tsx",import.meta.url),"utf8");
 const admin=readFileSync(new URL("../client/src/pages/AdminCenter.tsx",import.meta.url),"utf8");
 it("uses the same authenticated workspace shell as the other pages",()=>{
  expect(app.replace(/\s+/g, "")).toContain('<Routepath="/admin">{()=><AuthenticatedPage><AdminCenter/></AuthenticatedPage>}</Route>');
  expect(app).toMatch(/function WorkspaceRouter[\s\S]*?<FlowdocsShell>[\s\S]*?<KaiConciergeProvider>[\s\S]*?<Route path="\/admin">[\s\S]*?<\/KaiConciergeProvider>[\s\S]*?<\/FlowdocsShell>/);
  expect(app.match(/<FlowdocsShell>/g)).toHaveLength(1);
 });
 it("keeps the admin sidebar item and data access restricted to admins",()=>{
  expect(shell).toContain('label: "Admin Center", path: "/admin"');
  expect(shell).toContain('if (path === "/admin" && user.role !== "admin") return null');
  expect(admin).toContain('const allowed=user?.role==="admin"');
  expect(admin).toContain('enabled:allowed,retry:false');
 });
});
