import { afterEach, describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { registerOAuthRoutes } from "./_core/oauth";

let server: Server | undefined;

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

    const response = await fetch(`http://127.0.0.1:${port}/api/auth/google/start`, {
      redirect: "manual",
      headers: { host: "myflowdoc.com", "x-forwarded-proto": "https" },
    });

    expect(response.status).toBe(302);
    const authorizationUrl = new URL(response.headers.get("location") ?? "");
    expect(authorizationUrl.origin).toBe("https://accounts.google.com");
    expect(authorizationUrl.searchParams.get("client_id")).toBeTruthy();
    expect(authorizationUrl.searchParams.get("redirect_uri")).toBe(
      "https://myflowdoc.com/api/auth/google/callback"
    );
    expect(authorizationUrl.searchParams.get("scope")).toContain("openid");
  });
});
