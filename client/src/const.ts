export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Starts Google OAuth only from a user action or redirect effect.
export const startLogin = (returnPath?: string) => {
  const destination = returnPath ?? `${window.location.pathname}${window.location.search}`;
  const url = new URL("/api/auth/google/start", window.location.origin);
  if (destination.startsWith("/")) url.searchParams.set("return", destination);
  window.location.assign(url.toString());
};
