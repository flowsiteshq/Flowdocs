// The cookie selects the workspace on the server. This per-tab header prevents
// an older tab from writing to a different workspace after another tab switches.
let requestScope: string | undefined;
export function initializeWorkspaceScope(actorId: number, ownerId: number) {
  if (!requestScope || !requestScope.startsWith(`${actorId}:`)) requestScope = `${actorId}:${ownerId}`;
}
export function workspaceRequestHeaders() {
  return requestScope ? { "x-flowdocs-workspace": requestScope } : {};
}
export function workspaceDraftScope(user: { id: number; workspaceScopeId?: number }) {
  return !user.workspaceScopeId || user.workspaceScopeId === user.id ? user.id : `${user.id}-workspace-${user.workspaceScopeId}`;
}
