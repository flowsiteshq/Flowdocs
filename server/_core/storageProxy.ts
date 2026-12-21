import { workspaceAccessForRequest } from "../teamAccess";
import { TRPCError } from "@trpc/server";
import type { Express } from "express";
import { storageConfigured, storageGetSignedUrl, storageRead } from "../storage";
import { sdk } from "./sdk";
import { canAccessStoredFile, getDocumentDetail, getDocumentSealLayout } from "../db";

export function registerStorageProxy(app: Express) {
  // Workspace-only PDF delivery: no signing tokens or cross-origin storage redirects.
  app.get("/api/documents/:id/pdf", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.set("Referrer-Policy", "no-referrer");
    res.set("X-Content-Type-Options", "nosniff");
    let ownerId: number;
    let actor;
    try { actor = await sdk.authenticateRequest(req); }
    catch { res.status(401).send("Sign in to view this document"); return; }
    try { ownerId = (await workspaceAccessForRequest(actor, req)).ownerId; }
    catch (error) { res.status(error instanceof TRPCError && ["FORBIDDEN", "CONFLICT"].includes(error.code) ? 403 : 503).send("This workspace is unavailable. Return to FlowDocs and select an available workspace."); return; }
    const id = Number(req.params.id);
    const version = req.query.version ?? "original";
    if (!Number.isSafeInteger(id) || id < 1 || (version !== "original" && version !== "signed" && version !== "prepare")) {
      res.status(404).send("Document not found"); return;
    }
    try {
      const detail = await getDocumentDetail(ownerId, id);
      if(version==="prepare"&&detail?.document.status!=="draft"){res.status(404).send("Draft not found");return;}
      const layout=version==="prepare"?await getDocumentSealLayout(ownerId,id):undefined;
      const key = version === "signed" ? detail?.document.completionKey : layout?.baseKey??detail?.document.fileKey;
      if (!detail || !key) { res.status(404).send("PDF not found"); return; }
      if (!storageConfigured()) { res.status(503).send("PDF temporarily unavailable"); return; }
      const bytes = await storageRead(key);
      const title = detail.document.title.replace(/[^a-zA-Z0-9 _.-]/g, "_").replace(/\.pdf$/i, "").trim().slice(0, 120) || "FlowDocs";
      const filename = title + (version === "signed" ? " - signed" : " - original") + ".pdf";
      res.type("application/pdf");
      res.set("Content-Disposition", (req.query.download === "1" ? "attachment" : "inline") + '; filename="' + filename + '"');
      res.send(bytes);
    } catch {
      res.status(503).send("PDF temporarily unavailable");
    }
  });
  app.get("/manus-storage/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }

    let ownerId: number | undefined;
    try { ownerId = (await workspaceAccessForRequest(await sdk.authenticateRequest(req), req)).ownerId; } catch { /* public signing links use their own token */ }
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
      if (token && /\.pdf$/i.test(key)) {
        const bytes = await storageRead(key);
        res.set("Cache-Control", "private, no-store");
        res.set("Referrer-Policy", "no-referrer");
        res.set("X-Content-Type-Options", "nosniff");
        res.set("Content-Disposition", 'inline; filename="document.pdf"');
        res.type("application/pdf").send(bytes);
        return;
      }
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
