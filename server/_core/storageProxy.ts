import type { Express } from "express";
import { storageConfigured, storageGetSignedUrl } from "../storage";
import { sdk } from "./sdk";
import { canAccessStoredFile } from "../db";

export function registerStorageProxy(app: Express) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }

    let ownerId: number | undefined;
    try { ownerId = (await sdk.authenticateRequest(req)).id; } catch { /* public signing links use their own token */ }
    const token = typeof req.query.token === "string" ? req.query.token : undefined;
    try {
      if (!(await canAccessStoredFile(key, ownerId, token))) {
        res.status(404).send("File not found");
        return;
      }
    } catch {
      res.status(503).send("File temporarily unavailable");
      return;
    }

    if (!storageConfigured()) {
      res.status(503).send("Storage not configured");
      return;
    }
    try {
      const url = await storageGetSignedUrl(key);
      res.set("Cache-Control", "private, no-store");
      res.set("Referrer-Policy", "no-referrer");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}
