import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
describe("workspace sign-out",()=>{
 const shell=readFileSync(new URL("../client/src/components/FlowdocsShell.tsx",import.meta.url),"utf8");
 const app=readFileSync(new URL("../client/src/App.tsx",import.meta.url),"utf8");
 it("provides visible sidebar and topbar logout controls",()=>{
  expect(shell).toContain('className="nav-item fd-workspace-signout"');
  expect(shell).toContain('className="icon-button fd-top-signout"');
  expect(shell.match(/onClick=\{\(\)=>void signOut\(\)\}/g)).toHaveLength(2);
 });
 it("uses session logout and a full login-page navigation",()=>{
  expect(shell).toContain('await logout();');
  expect(shell).toContain('window.location.replace("/login")');
  expect(app.replace(/\s+/g, "")).toContain('<Routepath="/admin">{()=><AuthenticatedPage><AdminCenter/></AuthenticatedPage>}</Route>');
 });
});
