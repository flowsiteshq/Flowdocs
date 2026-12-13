import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { request, type Server } from "node:http";

// Exercise real OAuth routing with synthetic configuration. These tests should
// neither depend on deployment secrets nor contact the Google token endpoint.
vi.mock("./_core/env", () => ({ ENV: {
  cookieSecret: "synthetic-test-secret",
  databaseUrl: "",
  ownerOpenId: "",
  isProduction: false,
  forgeApiUrl: "",
  forgeApiKey: "",
  googleClientId: "synthetic-client.apps.googleusercontent.com",
  googleClientSecret: "synthetic-client-secret",
  publicUrl: "https://myflowdoc.com",
} }));
import { registerOAuthRoutes } from "./_core/oauth";

let server: Server | undefined;

// The native HTTP client preserves the Host header, unlike fetch in some Node versions.
function getRoute(port: number, path: string, host: string) {
  return new Promise<{ status: number; headers: Headers }>((resolve, reject) => {
    const req = request({ hostname: "127.0.0.1", port, path, headers: { host, "x-forwarded-proto": "https" } }, res => {
      const headers = new Headers();
      for (const [key, value] of Object.entries(res.headers)) {
        if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(", ") : value);
      }
      res.resume();
      res.once("end", () => resolve({ status: res.statusCode ?? 0, headers }));
    });
    req.once("error", reject);
    req.end();
  });
}


afterEach(async () => {
  if (!server) return;
  await new Promise<void>(resolve => server?.close(() => resolve()));
  server = undefined;
});

describe("Flowdocs Google OAuth runtime configuration", () => {
  it("returns a Google authorization redirect from the configured start route", async () => {
    const app = express();
    registerOAuthRoutes(app);
    server = app.listen(0);
    await new Promise<void>(resolve => server?.once("listening", () => resolve()));
    const port = (server.address() as AddressInfo).port;

    const response = await getRoute(port, "/api/auth/google/start", "myflowdoc.com");

    expect(response.status).toBe(302);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toMatch(/__Host-oauth_state=.*HttpOnly; Secure; SameSite=Lax/);
    const authorizationUrl = new URL(response.headers.get("location") ?? "");
    expect(authorizationUrl.origin).toBe("https://accounts.google.com");
    expect(authorizationUrl.searchParams.get("client_id")).toBeTruthy();
    expect(authorizationUrl.searchParams.get("redirect_uri")).toBe(
      "https://myflowdoc.com/api/auth/google/callback"
    );
    expect(authorizationUrl.searchParams.get("scope")).toContain("openid");

    const alternate = await getRoute(port, "/api/auth/google/start?return=%2Fsignature-studio", "www.myflowdoc.com");
    expect(alternate.status).toBe(302);
    expect(alternate.headers.get("location")).toBe("https://myflowdoc.com/api/auth/google/start?return=%2Fsignature-studio");
    expect(alternate.headers.get("set-cookie")).toBeNull();
  });

  it("returns interrupted sign-ins to the friendly login screen", async () => {
    const app = express();
    registerOAuthRoutes(app);
    server = app.listen(0);
    await new Promise<void>(resolve => server?.once("listening", () => resolve()));
    const port = (server.address() as AddressInfo).port;
    const response = await getRoute(port, "/api/auth/google/callback", "myflowdoc.com");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/login?auth_error=expired");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
