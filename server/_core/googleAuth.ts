import { GOOGLE_CALLBACK_PATH, buildGoogleCallbackUrl, googleOpenId } from "@shared/googleAuth";
import { OAuth2Client } from "google-auth-library";
import type { Request } from "express";
import { ENV } from "./env";

export type GoogleIdentity = {
  openId: string;
  email: string;
  name: string | null;
};

function getConfiguredOrigin(req: Request): string {
  if (ENV.publicUrl) return ENV.publicUrl;
  const forwardedProto = req.headers["x-forwarded-proto"];
  const protocol = typeof forwardedProto === "string" ? forwardedProto.split(",")[0] : req.protocol;
  const forwardedHost = req.headers["x-forwarded-host"];
  const host = typeof forwardedHost === "string" ? forwardedHost.split(",")[0] : req.get("host");
  if (!host) throw new Error("Unable to determine public Flowdocs origin");
  return `${protocol}://${host}`;
}

export function getGoogleCallbackUrl(req: Request): string {
  return buildGoogleCallbackUrl(getConfiguredOrigin(req));
}

function getGoogleClient(redirectUri: string): OAuth2Client {
  if (!ENV.googleClientId || !ENV.googleClientSecret) {
    throw new Error("Google OAuth credentials are not configured");
  }
  return new OAuth2Client({
    clientId: ENV.googleClientId,
    clientSecret: ENV.googleClientSecret,
    redirectUri,
  });
}

export function getGoogleAuthorizationUrl(req: Request, state: string): string {
  const redirectUri = getGoogleCallbackUrl(req);
  return getGoogleClient(redirectUri).generateAuthUrl({
    access_type: "online",
    include_granted_scopes: true,
    prompt: "select_account",
    scope: ["openid", "email", "profile"],
    state,
  });
}

export async function getGoogleIdentity(req: Request, code: string): Promise<GoogleIdentity> {
  const redirectUri = getGoogleCallbackUrl(req);
  const client = getGoogleClient(redirectUri);
  const { tokens } = await client.getToken(code);
  if (!tokens.id_token) throw new Error("Google OAuth response did not include an ID token");

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: ENV.googleClientId,
  });
  const profile = ticket.getPayload();
  if (!profile?.sub || !profile.email || profile.email_verified !== true) {
    throw new Error("Google account identity could not be verified");
  }

  return {
    openId: googleOpenId(profile.sub),
    email: profile.email,
    name: profile.name ?? null,
  };
}

export { GOOGLE_CALLBACK_PATH };
