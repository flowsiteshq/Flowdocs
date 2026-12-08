import type { Express, Request, Response } from "express";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { users, ownerCredentials } from "../../drizzle/schema";
import { getDb } from "../db";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";

const scryptAsync = promisify(scrypt);
const digest = (value: string) => createHash("sha256").update(value).digest();
const attempts = new Map<string, { count: number; until: number }>();
function rateLimited(req: Request) {
  const now = Date.now();
  // Bound memory use while retaining per-client rate limiting.
  attempts.forEach((value, key) => { if (value.until <= now) attempts.delete(key); });
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  if (!attempts.has(ip) && attempts.size >= 5000) return true;
  const previous = attempts.get(ip);
  const current = previous && previous.until > now ? previous : { count: 0, until: now + 15 * 60 * 1000 };
  current.count++;
  attempts.set(ip, current);
  return current.count > 12;
}
export async function hashOwnerPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const result = await scryptAsync(password, salt, 64) as Buffer;
  return salt + ":" + result.toString("hex");
}
async function checkPassword(password: string, hash: string) {
  const [salt, expected] = hash.split(":");
  if (!salt || !expected || !/^[a-f0-9]{128}$/.test(expected)) return false;
  const actual = (await hashOwnerPassword(password, salt)).split(":")[1];
  return timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}
const credentials = z.object({ email: z.string().email().max(320), password: z.string().min(12).max(128), invite: z.string().max(128).optional() });
function sameOrigin(req: Request) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const host = new URL(origin).host;
    return host === req.get("host");
  } catch { return false; }
}
export function registerOwnerAuth(app: Express) {
  app.get("/api/auth/options", (_req, res) => res.json({ google: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET), owner: !!process.env.FLOWDOCS_OWNER_EMAIL }));
  app.post("/api/auth/owner", async (req: Request, res: Response) => {
    if (!sameOrigin(req)) return res.status(403).json({ error: "Invalid request origin" });
    if (rateLimited(req)) return res.status(429).json({ error: "Too many attempts. Please try again in 15 minutes." });
    const parsed = credentials.safeParse(req.body);
    const ownerEmail = process.env.FLOWDOCS_OWNER_EMAIL?.toLowerCase().trim();
    if (!parsed.success || !ownerEmail || parsed.data.email.toLowerCase().trim() !== ownerEmail) return res.status(401).json({ error: "Invalid owner credentials" });
    const input = parsed.data;
    try {
      const db = await getDb();
      if (!db) return res.status(503).json({ error: "Workspace unavailable" });
      const openId = "owner:" + digest(ownerEmail).toString("hex").slice(0, 56);
      let user = (await db.select().from(users).where(eq(users.openId, openId)).limit(1))[0];
      const existing = user ? (await db.select().from(ownerCredentials).where(eq(ownerCredentials.userId, user.id)).limit(1))[0] : undefined;
      if (existing) {
        if (!(await checkPassword(input.password, existing.passwordHash))) return res.status(401).json({ error: "Invalid owner credentials" });
      } else {
        const invite = process.env.FLOWDOCS_OWNER_INVITE;
        if (!invite || !input.invite || !timingSafeEqual(digest(input.invite), digest(invite))) return res.status(401).json({ error: "A valid owner invitation code is required for first-time setup" });
        const passwordHash = await hashOwnerPassword(input.password);
        user = await db.transaction(async tx => {
          await tx.insert(users).values({ openId, email: ownerEmail, name: "FlowDocs Owner", loginMethod: "owner", role: "admin" }).onDuplicateKeyUpdate({ set: { openId } });
          const created = (await tx.select().from(users).where(eq(users.openId, openId)).limit(1))[0];
          await tx.insert(ownerCredentials).values({ userId: created.id, passwordHash });
          return created;
        });
      }
      const token = await sdk.createSessionToken(user.openId, { name: user.name || ownerEmail, expiresInMs: 7 * 86400000 });
      res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(req), sameSite: "lax", maxAge: 7 * 86400000 });
      return res.json({ success: true });
    } catch (error) {
      console.error("Owner sign-in failed", error instanceof Error ? error.name : "Unknown error");
      return res.status(503).json({ error: "Unable to sign in. Please try again." });
    }
  });
}
