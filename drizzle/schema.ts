import type { WaiverPortalConfig } from "../shared/waiverPortal";
import type { TemplateFill } from "../shared/studioTemplateFill";
import type { ConciergeState } from "../shared/kaiConcierge";
import {
  boolean,
  int,
  json,
  mysqlEnum,
  mediumtext,
  mysqlTable,
  primaryKey,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const ownerCredentials = mysqlTable("ownerCredentials", {
  userId: int("userId").primaryKey().notNull(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
});

export const subscriptions = mysqlTable("subscriptions", {
  userId: int("userId").primaryKey().notNull(),
  checkoutSessionId: varchar("checkoutSessionId", { length: 255 }).notNull().unique(),
  stripeCustomerId: varchar("stripeCustomerId", { length: 255 }),
  stripeSubscriptionId: varchar("stripeSubscriptionId", { length: 255 }),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const documents = mysqlTable("documents", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["draft", "pending", "completed", "declined", "void"])
    .default("draft")
    .notNull(),
  fileKey: varchar("fileKey", { length: 512 }),
  fileUrl: varchar("fileUrl", { length: 1024 }),
  completionKey: varchar("completionKey", { length: 512 }),
  completionUrl: varchar("completionUrl", { length: 1024 }),
  pageCount: int("pageCount").default(1).notNull(),
  message: text("message"),
  draftSigners: json("draftSigners").$type<{role:string}[]>(),
  signingMode: mysqlEnum("signingMode", ["parallel", "sequential"]).notNull().default("parallel"),
  sentAt: timestamp("sentAt"),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const documentRecipients = mysqlTable("documentRecipients", {
  id: int("id").autoincrement().primaryKey(),
  documentId: int("documentId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  signingToken: varchar("signingToken", { length: 64 }).notNull().unique(),
  signatureKey: varchar("signatureKey", { length: 512 }),
  signatureUrl: varchar("signatureUrl", { length: 1024 }),
  signingOrder: int("signingOrder").default(1).notNull(),
  status: mysqlEnum("status", ["pending", "viewed", "signed", "declined"])
    .default("pending")
    .notNull(),
  signedAt: timestamp("signedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const documentFields = mysqlTable("documentFields", {
  id: int("id").autoincrement().primaryKey(),
  documentId: int("documentId").notNull(),
  recipientId: int("recipientId"),
  draftSignerOrder: int("draftSignerOrder"),
  fieldType: mysqlEnum("fieldType", ["signature", "initials", "date", "text"]).notNull(),
  label: varchar("label", { length: 255 }).notNull(),
  isRequired: boolean("isRequired").default(true).notNull(),
  page: int("page").default(1).notNull(),
  x: int("x").notNull(),
  y: int("y").notNull(),
  width: int("width").notNull(),
  height: int("height").notNull(),
  value: text("value"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const documentEvents = mysqlTable("documentEvents", {
  id: int("id").autoincrement().primaryKey(),
  documentId: int("documentId").notNull(),
  recipientId: int("recipientId"),
  actorName: varchar("actorName", { length: 255 }).notNull(),
  eventType: varchar("eventType", { length: 64 }).notNull(),
  detail: text("detail").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull(),
  documentId: int("documentId"),
  category: mysqlEnum("category", ["signing", "document", "workspace"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  detail: text("detail").notNull(),
  destination: varchar("destination", { length: 512 }),
  isRead: boolean("isRead").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const documentTemplates = mysqlTable("documentTemplates", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  sourceDocumentId: int("sourceDocumentId"),
  fieldBlueprint: json("fieldBlueprint"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const contacts = mysqlTable("contacts", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  company: varchar("company", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const teamMembers = mysqlTable("teamMembers", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  role: mysqlEnum("role", ["owner", "admin", "member"]).default("member").notNull(),
  inviteStatus: mysqlEnum("inviteStatus", ["active", "invited"]).default("invited").notNull(),
  userId: int("userId"),
  inviteTokenHash: varchar("inviteTokenHash", { length: 64 }),
  inviteExpiresAt: timestamp("inviteExpiresAt"),
  invitedAt: timestamp("invitedAt"),
  acceptedAt: timestamp("acceptedAt"),
  revokedAt: timestamp("revokedAt"),
  deliveryStatus: mysqlEnum("deliveryStatus", ["pending", "sent", "failed", "manual"]).default("manual").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Document = typeof documents.$inferSelect;
export type InsertDocument = typeof documents.$inferInsert;

export const kaiUsage = mysqlTable("kaiUsage", { userId: int("userId").notNull(), period: varchar("period", {length:7}).notNull(), used: int("used").notNull().default(0), lastRequest: timestamp("lastRequest") }, t => [primaryKey({columns:[t.userId,t.period]})]);

export const billingEvents = mysqlTable("billingEvents", {
  eventId:varchar("eventId",{length:255}).notNull(),
  subscriptionId:varchar("subscriptionId",{length:255}).notNull(),
  userId:int("userId").notNull(),
  eventType:varchar("eventType",{length:100}).notNull(),
  eventCreatedAt:timestamp("eventCreatedAt").notNull(),
  needsReview:boolean("needsReview").notNull().default(false),
  createdAt:timestamp("createdAt").notNull().defaultNow(),
}, t=>[primaryKey({columns:[t.eventId,t.subscriptionId]})]);

// Separate document credits from legacy per-response usage.
export const kaiCreditUsage = mysqlTable("kaiCreditUsage", {
  userId: int("userId").notNull(), period: varchar("period",{length:7}).notNull(),
  used: int("used").notNull().default(0), requests: int("requests").notNull().default(0),
  lastRequest: timestamp("lastRequest"), lockId: varchar("lockId",{length:36}), lockUntil: timestamp("lockUntil"),
}, t=>[primaryKey({columns:[t.userId,t.period]})]);

export const kaiCreditJobs = mysqlTable("kaiCreditJobs", {
  userId: int("userId").notNull(), workflowId: varchar("workflowId",{length:36}).notNull(),
  mode: mysqlEnum("mode",["draft","review","help"]).notNull(),
  output: text("output"), revisions: int("revisions").notNull().default(0),
  completedAt: timestamp("completedAt"),
}, t=>[primaryKey({columns:[t.userId,t.workflowId]})]);

// Account-owned workspace preferences; never modify Google identity or legal billing data.
export const workspacePreferences = mysqlTable("workspacePreferences", {
  userId: int("userId").primaryKey().notNull(),
  workspaceName: varchar("workspaceName", { length: 80 }).notNull().default("Default workspace"),
  organizationName: varchar("organizationName", { length: 120 }).notNull().default(""),
  sendingPaused: boolean("sendingPaused").notNull().default(false),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const documentStudioDrafts = mysqlTable("documentStudioDrafts", {
  documentId: int("documentId").primaryKey().notNull(),
  ownerId: int("ownerId").notNull(),
  body: text("body").notNull(),
  templateFill: json("templateFill").$type<TemplateFill>(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const documentReminders = mysqlTable("documentReminders", {
  documentId: int("documentId").primaryKey().notNull(),
  ownerId: int("ownerId").notNull(),
  enabled: boolean("enabled").default(false).notNull(),
  attempts: int("attempts").default(0).notNull(),
  nextAt: timestamp("nextAt"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// FlowDocs Pay is separate from the SaaS subscription integration.
// Only sandbox-connected merchants are supported in the initial pilot.
export const payMerchants = mysqlTable("payMerchants", {
  ownerId: int("ownerId").primaryKey().notNull(),
  stripeAccountId: varchar("stripeAccountId", {length:255}).notNull().unique(),
  mode: mysqlEnum("mode",["test"]).notNull().default("test"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export const payRequests = mysqlTable("payRequests",{
  documentId:int("documentId").primaryKey().notNull(),
  ownerId:int("ownerId").notNull(),
  payerEmail:varchar("payerEmail",{length:320}).notNull(),
  items:json("items").notNull(),
  amount:int("amount").notNull(),
  currency:varchar("currency",{length:3}).notNull().default("usd"),
  enabled:boolean("enabled").notNull().default(false),
  stripeAccountId:varchar("stripeAccountId",{length:255}),
  status:mysqlEnum("status",["unpaid","processing","paid","failed","partially_refunded","refunded","disputed"]).notNull().default("unpaid"),
  checkoutSessionId:varchar("checkoutSessionId",{length:255}).unique(),
  paymentIntentId:varchar("paymentIntentId",{length:255}).unique(),
  checkoutAttempt:int("checkoutAttempt").notNull().default(0),
  paidAt:timestamp("paidAt"),
  updatedAt:timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export const payEvents = mysqlTable("payEvents",{
  eventId:varchar("eventId",{length:255}).primaryKey().notNull(),
  documentId:int("documentId").notNull(),
  eventType:varchar("eventType",{length:100}).notNull(),
  createdAt:timestamp("createdAt").defaultNow().notNull(),
});

// Account-owned decorative branding; never represents authentication or signing consent.
export const workspaceBrandKits = mysqlTable("workspaceBrandKits", {
  userId: int("userId").primaryKey().notNull(),
  companyName: varchar("companyName",{length:60}).notNull().default(""),
  monogram: varchar("monogram",{length:4}).notNull().default(""),
  color: mysqlEnum("color",["navy","blue","gold","black","teal","red"]).notNull().default("navy"),
  style: mysqlEnum("style",["round","square","stamp"]).notNull().default("round"),
  establishedYear: varchar("establishedYear",{length:4}).notNull().default(""),
  curvedText: boolean("curvedText").notNull().default(false),
  border: mysqlEnum("border",["double","single","braided","scalloped"]).notNull().default("double"),
  sealCenter: mysqlEnum("sealCenter",["monogram","logo"]).notNull().default("monogram"),
  showLogo: boolean("showLogo").notNull().default(false),
  showSeal: boolean("showSeal").notNull().default(false),
  logo: mediumtext("logo"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

// Immutable design snapshot and the unmarked source allow draft seals to be moved
// repeatedly without stamping over the preceding PDF. Only owners can read this.
export const documentSealLayouts = mysqlTable("documentSealLayouts", {
  documentId: int("documentId").primaryKey().notNull(),
  ownerId: int("ownerId").notNull(),
  baseKey: varchar("baseKey",{length:512}).notNull(),
  baseUrl: varchar("baseUrl",{length:1024}).notNull(),
  brand: json("brand").notNull(),
  placements: json("placements").notNull(),
});

/** Durable, idempotent transactional delivery to each distinct signer and sender. */
export const completionEmails = mysqlTable("completionEmails", {
  documentId: int("documentId").notNull(),
  email: varchar("email", {length:320}).notNull(),
  name: varchar("name", {length:255}).notNull(),
  recipientId: int("recipientId"),
  state: mysqlEnum("state",["queued","sent","failed"]).notNull().default("queued"),
  attempts: int("attempts").notNull().default(0),
  nextAt: timestamp("nextAt").notNull().defaultNow(),
  sentAt: timestamp("sentAt"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
}, t=>[primaryKey({columns:[t.documentId,t.email]})]);

/** Mailbox ownership challenges grant only read-only access to received agreements. */
export const receivedAccessChallenges = mysqlTable("receivedAccessChallenges", {
  email: varchar("email",{length:320}).primaryKey().notNull(),
  tokenHash: varchar("tokenHash",{length:64}).notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  consumedAt: timestamp("consumedAt"),
  windowStartedAt: timestamp("windowStartedAt").notNull(),
  lastRequestedAt: timestamp("lastRequestedAt").notNull(),
  requests: int("requests").notNull().default(1),
});

export const customerFeedback = mysqlTable("customerFeedback", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  category: mysqlEnum("category", ["bug", "feature", "general"]).notNull(),
  rating: int("rating"),
  message: text("message").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export const adminActivity = mysqlTable("adminActivity", {
  id: int("id").autoincrement().primaryKey(),
  adminId: int("adminId").notNull(),
  customerId: int("customerId").notNull(),
  action: varchar("action", {length: 32}).notNull(),
  detail: text("detail").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const welcomeEmails = mysqlTable("welcomeEmails", {
  userId: int("userId").primaryKey().notNull(),
  email: varchar("email", {length:320}).notNull(),
  name: varchar("name", {length:255}).notNull(),
  copyVersion: int("copyVersion").notNull().default(1),
  state: mysqlEnum("state", ["queued","sent","failed"]).notNull().default("queued"),
  attempts: int("attempts").notNull().default(0),
  nextAt: timestamp("nextAt").notNull().defaultNow(),
  sentAt: timestamp("sentAt"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

/** Reusable waiver forms, with an immutable copy of each signed version. */
export const waiverForms = mysqlTable("waiverForms", {
  id: int("id").autoincrement().primaryKey(),
  ownerId: int("ownerId").notNull(),
  publicToken: varchar("publicToken",{length:64}).notNull().unique(),
  title: varchar("title",{length:255}).notNull(),
  body: mediumtext("body").notNull(),
  organization: varchar("organization",{length:255}).notNull(),
  businessLogo: mediumtext("businessLogo"),
  signerPolicy: mysqlEnum("signerPolicy",["either","self","guardian"]).notNull().default("either"),
  validityDays: int("validityDays").notNull().default(365),
  retentionDays: int("retentionDays").notNull().default(365),
  revision: int("revision").notNull().default(1),
  active: boolean("active").notNull().default(false),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow().onUpdateNow(),
});
export const waiverRecords = mysqlTable("waiverRecords", {
  id: int("id").autoincrement().primaryKey(),
  formId: int("formId").notNull(),
  ownerId: int("ownerId").notNull(),
  receiptHash: varchar("receiptHash",{length:64}).notNull().unique(),
  revision: int("revision").notNull(),
  title: varchar("title",{length:255}).notNull(),
  body: mediumtext("body").notNull(),
  organization: varchar("organization",{length:255}).notNull(),
  businessLogo: mediumtext("businessLogo"),
  participant: varchar("participant",{length:255}).notNull(),
  signer: varchar("signer",{length:255}).notNull(),
  email: varchar("email",{length:320}).notNull(),
  signerType: mysqlEnum("signerType",["self","guardian"]).notNull(),
  signature: varchar("signature",{length:255}).notNull(),
  signatureDrawing: json("signatureDrawing").$type<number[][][]>(),
  consent: text("consent").notNull(),
  digest: varchar("digest",{length:64}).notNull(),
  signedAt: timestamp("signedAt").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  retainUntil: timestamp("retainUntil").notNull(),
  voidedAt: timestamp("voidedAt"),
});

export const waiverPortals = mysqlTable("waiverPortals", {
  ownerId: int("ownerId").primaryKey().notNull(),
  slug: varchar("slug",{length:48}).notNull().unique(),
  config: json("config").$type<WaiverPortalConfig>().notNull(),
  revision: int("revision").notNull().default(1),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/** Private, durable Kai conversations, separated by workspace and authenticated actor. */
export const kaiConciergeSessions = mysqlTable("kaiConciergeSessions", {
  id: varchar("id", { length: 36 }).primaryKey().notNull(),
  ownerId: int("ownerId").notNull(), actorId: int("actorId").notNull(), workflowId: varchar("workflowId", { length: 36 }).notNull(),
  mode: mysqlEnum("mode", ["draft", "review", "help"]).default("draft").notNull(), version: int("version").default(0).notNull(),
  documentId: int("documentId"), data: json("data").$type<ConciergeState>().notNull(),
  status: mysqlEnum("status", ["collecting", "draft", "prepared", "working", "error"]).default("collecting").notNull(),
  lastError: text("lastError"), lastTurnId: varchar("lastTurnId", { length: 36 }), lockId: varchar("lockId", { length: 36 }), lockUntil: timestamp("lockUntil"),
  createdAt: timestamp("createdAt").defaultNow().notNull(), updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export const kaiConciergeTurns = mysqlTable("kaiConciergeTurns", {
  sessionId: varchar("sessionId", { length: 36 }).notNull(), turnId: varchar("turnId", { length: 36 }).notNull(),
  requestHash: varchar("requestHash", { length: 64 }).notNull(), baseOutputHash: varchar("baseOutputHash", { length: 64 }).notNull(),
  status: mysqlEnum("status", ["working", "completed", "failed"]).default("working").notNull(), reply: mediumtext("reply"), kind: varchar("kind", { length: 32 }), error: text("error"),
  createdAt: timestamp("createdAt").defaultNow().notNull(), updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, t => [primaryKey({ columns: [t.sessionId, t.turnId] })]);
