import "dotenv/config";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import path from "node:path";
import { verifyPrivateStorage } from "./storage";
import { runKaiSmokeTest, runKaiDraftSmokeTest, runKaiKnowledgeSmokeTest, runKaiStateResearchSmokeTest } from "./kaiSmoke";

async function run() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for migrations");
  const connection = await mysql.createConnection(url);
  try {
    const db = drizzle(connection);
    await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
    await connection.query("SELECT id FROM users LIMIT 1");
    await connection.query("SELECT id, revision, businessLogo, signerPolicy FROM waiverForms LIMIT 1");
    await connection.query("SELECT id, signatureDrawing, businessLogo FROM waiverRecords LIMIT 1");
    await connection.query("SELECT ownerId, slug, config, revision FROM waiverPortals LIMIT 1");
    await connection.query("SELECT id, userId, inviteTokenHash, inviteExpiresAt, acceptedAt, revokedAt, deliveryStatus FROM teamMembers LIMIT 1");
    await connection.query("SELECT id, ownerId, actorId, workflowId, version, documentId, data FROM kaiConciergeSessions LIMIT 1");
    await connection.query("SELECT sessionId, turnId, requestHash, baseOutputHash, status FROM kaiConciergeTurns LIMIT 1");
    console.log("FlowDocs database migrations verified");
  } finally { await connection.end(); }
  await verifyPrivateStorage();
  console.log("FlowDocs private file storage verified");
  if (process.env.KAI_SMOKE_TEST === "true") await runKaiSmokeTest();
  if (process.env.KAI_DRAFT_SMOKE_TEST === "true") await runKaiDraftSmokeTest();
  if (process.env.KAI_KNOWLEDGE_SMOKE_TEST === "true") await runKaiKnowledgeSmokeTest();
  if (process.env.KAI_STATE_SMOKE_TEST === "true") await runKaiStateResearchSmokeTest();
}
run().catch(error => { console.error("Database migration failed", error instanceof Error ? error.message : "Unknown error"); process.exitCode = 1; });
