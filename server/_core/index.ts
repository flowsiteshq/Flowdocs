import { registerFlowSitesAgreements } from "../flowsitesAgreements";
import { registerReceivedDocuments } from "../receivedDocuments";
import { startWelcomeEmailScheduler } from "../welcomeEmails";
import { startCompletionEmailScheduler } from "../completionEmails";
import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerOwnerAuth } from "./ownerAuth";
import { registerStorageProxy } from "./storageProxy";
import { startReminderScheduler } from "../reminders";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { registerPayWebhook } from "../payWebhook";
import { registerStripeWebhook } from "../stripe";
import { getDb } from "../db";
import { sql } from "drizzle-orm";
import { registerMarketingLibrary } from "../marketingLibrary";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    res.set("Referrer-Policy", "no-referrer");
    // Invitation URLs contain one-use credentials. Do not retain the HTML in
    // browser/proxy caches, even though acceptance also verifies the account.
    if (req.path.startsWith("/team/invite/")) res.set("Cache-Control", "private, no-store");
    next();
  });
  const server = createServer(app);
  app.get("/api/health", async (_req, res) => {
    try {
      const db = await getDb();
      if (!db) throw new Error("Database not configured");
      await db.execute(sql`SELECT id FROM users LIMIT 1`);
      res.json({ status: "ok" });
    } catch { res.status(503).json({ status: "unavailable" }); }
  });
  registerStripeWebhook(app);
  registerPayWebhook(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerFlowSitesAgreements(app);
  registerStorageProxy(app);
  registerReceivedDocuments(app);
  registerOAuthRoutes(app);
  registerOwnerAuth(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // Public editorial pages use real server-rendered HTML, independent of the authenticated application.
  registerMarketingLibrary(app);
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
    startReminderScheduler();
    startCompletionEmailScheduler();
    startWelcomeEmailScheduler();
    if (process.env.KAI_EXPRESS_SMOKE_TEST === "true") {
      void import("../expressSmoke").then(module => module.runExpressSmokeTest()).catch(() => {
        console.warn("KAI_EXPRESS_SMOKE " + JSON.stringify({ caseId: "startup", status: "incomplete", elapsedMs: 0, characterCount: 0, requiredFactChecks: { diagnosticStarted: false } }));
      });
    }
  });
}

startServer().catch(error => { console.error(error); process.exitCode = 1; });
