import { COOKIE_NAME, ONE_YEAR_MS, OAUTH_STATE_COOKIE, decodeOAuthState, encodeOAuthState } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import type { Express, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { getGoogleAuthorizationUrl, getGoogleCallbackUrl, getGoogleIdentity } from "./googleAuth";
import { sdk } from "./sdk";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

function safeReturnPath(value?: string): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") && !/[\x00-\x1f\x7f]/.test(value) ? value : "/dashboard";
}

function signInRecovery(res: Response, reason: "expired" | "cancelled" | "unavailable") {
  res.redirect(303, "/login?auth_error=" + reason);
}

export function registerOAuthRoutes(app: Express) {
  app.get("/api/auth/google/start", (req: Request, res: Response) => {
    res.set("Cache-Control", "no-store");
    try {
      const redirectUri = getGoogleCallbackUrl(req);
      // Set the host-only verification cookie on the actual callback origin.
      // In particular, www and the apex domain cannot share __Host cookies.
      const canonical = new URL(redirectUri);
      const returnPath = safeReturnPath(getQueryParam(req, "return"));
      if (req.get("host")?.toLowerCase() !== canonical.host.toLowerCase()) {
        const start = new URL("/api/auth/google/start", canonical);
        start.searchParams.set("return", returnPath);
        res.redirect(302, start.toString());
        return;
      }
      const nonce = randomUUID();
      const state = encodeOAuthState({ redirectUri, nonce, returnPath });
      res.cookie(OAUTH_STATE_COOKIE, nonce, {
        httpOnly: true,
        path: "/",
        maxAge: 10 * 60 * 1000,
        secure: true,
        sameSite: "lax",
      });
      res.redirect(302, getGoogleAuthorizationUrl(req, state));
    } catch (error) {
      console.error("[Google OAuth] Start failed", error);
      signInRecovery(res, "unavailable");
    }
  });

  app.get("/api/auth/google/callback", async (req: Request, res: Response) => {
    res.set("Cache-Control", "no-store");
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      signInRecovery(res, getQueryParam(req, "error") === "access_denied" ? "cancelled" : "expired");
      return;
    }

    const { nonce, redirectUri, returnPath } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce || redirectUri !== getGoogleCallbackUrl(req)) {
      signInRecovery(res, "expired");
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "lax" });

    try {
      const identity = await getGoogleIdentity(req, code);
      await db.upsertUser({
        openId: identity.openId,
        name: identity.name,
        email: identity.email,
        loginMethod: "google",
        lastSignedIn: new Date(),
      });
      const sessionToken = await sdk.createSessionToken(identity.openId, {
        name: identity.name || identity.email,
        expiresInMs: ONE_YEAR_MS,
      });
      res.cookie(COOKIE_NAME, sessionToken, {
        ...getSessionCookieOptions(req),
        maxAge: ONE_YEAR_MS,
      });
      res.redirect(302, new URL(safeReturnPath(returnPath), redirectUri).toString());
    } catch (error) {
      console.error("[Google OAuth] Callback failed", error);
      signInRecovery(res, "unavailable");
    }
  });
}
