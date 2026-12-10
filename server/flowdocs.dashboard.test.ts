import {describe,it,expect} from "vitest";
import {dashboardStats} from "../shared/dashboardStats";
describe("Dashboard statistics",()=>{
 it("counts real document states and UTC monthly events without inventing data",()=>{
  const docs=[
   {status:"draft",createdAt:"2026-12-01T00:00:00Z",sentAt:null,recipients:[]},
   {status:"pending",createdAt:"2026-11-30T23:59:59Z",sentAt:"2026-12-01T00:00:00Z",recipients:[{signedAt:null}]},
   {status:"completed",createdAt:"2026-11-20T00:00:00Z",sentAt:"2026-11-21T00:00:00Z",recipients:[{signedAt:"2026-12-03T00:00:00Z"},{signedAt:"2026-11-30T23:59:59Z"}]},
   {status:"void",createdAt:"2027-01-01T00:00:00Z",sentAt:null,recipients:[]}
  ];
  expect(dashboardStats(docs,new Date("2026-12-09T23:00:00Z"))).toEqual({drafts:1,pending:1,completed:1,createdThisMonth:1,sentThisMonth:1,signedThisMonth:1});
 });
 it("returns zero for an empty document collection",()=>expect(Object.values(dashboardStats([]))).toEqual([0,0,0,0,0,0]));
});
