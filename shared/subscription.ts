export function hasVerifiedSubscriptionSession(sessionId: string | null | undefined) {
  return Boolean(sessionId && sessionId.trim().length >= 8);
}

export function subscriptionGateMessage(sessionId: string | null | undefined) {
  return hasVerifiedSubscriptionSession(sessionId)
    ? null
    : "Choose a Flowdocs plan before sending your first document.";
}

export function subscriptionUpgradePath(documentId: number) {
  return `/upgrade?document=${documentId}`;
}
