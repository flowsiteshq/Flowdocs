export type DashboardDoc = {status:string; createdAt:Date|string; sentAt:Date|string|null; recipients:{signedAt:Date|string|null}[]};
export function dashboardStats(docs:DashboardDoc[],now=new Date()) {
 const start=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1);
 const end=Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1);
 const within=(v:Date|string|null)=>v!==null && new Date(v).getTime()>=start && new Date(v).getTime()<end;
 return {pending:docs.filter(d=>d.status==="pending").length,completed:docs.filter(d=>d.status==="completed").length,drafts:docs.filter(d=>d.status==="draft").length,
 createdThisMonth:docs.filter(d=>within(d.createdAt)).length,sentThisMonth:docs.filter(d=>within(d.sentAt)).length,signedThisMonth:docs.reduce((n,d)=>n+d.recipients.filter(r=>within(r.signedAt)).length,0)};
}
