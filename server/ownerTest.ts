export function isOwnerTestAccount(user: { role: string; loginMethod: string | null; email: string | null }) {
  return process.env.FLOWDOCS_OWNER_TEST_MODE === "true" && user.role === "admin" && user.loginMethod === "owner" && !!process.env.FLOWDOCS_OWNER_EMAIL && user.email?.toLowerCase() === process.env.FLOWDOCS_OWNER_EMAIL.toLowerCase();
}
