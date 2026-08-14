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

function getSafeReturnPath(req: Request): string {
  const value = getQueryParam(req, "return");
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

export function registerOAuthRoutes(app: Express) {
  app.get("/api/auth/google/start", (req: Request, res: Response) => {
    try {
      const redirectUri = getGoogleCallbackUrl(req);
      const nonce = randomUUID();
      const state = encodeOAuthState({ redirectUri, nonce, returnPath: getSafeReturnPath(req) });
      res.cookie(OAUTH_STATE_COOKIE, nonce, {
        httpOnly: true,
        path: "/",
        maxAge: 10 * 60 * 1000,
        secure: true,
        sameSite: "none",
      });
      res.redirect(302, getGoogleAuthorizationUrl(req, state));
    } catch (error) {
      console.error("[Google OAuth] Start failed", error);
      res.status(503).json({ error: "Google sign-in is not configured" });
    }
  });

  app.get("/api/auth/google/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }

    const { nonce, redirectUri, returnPath } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce || redirectUri !== getGoogleCallbackUrl(req)) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "none" });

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
      res.redirect(302, new URL(returnPath && returnPath.startsWith("/") ? returnPath : "/dashboard", redirectUri).toString());
    } catch (error) {
      console.error("[Google OAuth] Callback failed", error);
      res.status(500).json({ error: "Google sign-in could not be completed" });
    }
  });
}
