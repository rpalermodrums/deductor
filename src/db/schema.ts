import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const schemaVersion = sqliteTable("schema_version", {
  id: integer("id").primaryKey(),
  version: text("version").notNull(),
  appliedAt: text("applied_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const workspaces = sqliteTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default("My 2025 Taxes"),
  taxYear: integer("tax_year").notNull().default(2025),
  filingStatus: text("filing_status").notNull().default("single"),
  nyResidency: text("ny_residency").notNull().default("resident"),
  nycResidency: text("nyc_residency").notNull().default("resident"),
  selfEmployed: text("self_employed_status").notNull().default("yes"),
  homeBase: text("home_base").notNull().default("nyc"),
  maintainedHomeBase: text("maintained_home_base").notNull().default("yes"),
  outsideUS: text("outside_us").notNull().default("none"),
  homeOffice: text("home_office").notNull().default("unknown"),
  businessInNYC: text("business_in_nyc").notNull().default("unsure"),
  businessInMCTD: text("business_in_mctd").notNull().default("unsure"),
  grossBusinessIncome: integer("gross_business_income").notNull().default(0),
  mctdIncome: integer("mctd_income").notNull().default(0),
  notes: text("notes").notNull().default(""),
  isDefault: integer("is_default", { mode: "boolean" })
    .notNull()
    .default(false),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const auditEvents = sqliteTable("audit_events", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  detail: text("detail"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const gigs = sqliteTable("gigs", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  name: text("name").notNull(),
  clientName: text("client_name").notNull().default(""),
  ein: text("ein"),
  industry: text("industry"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const gmailAccounts = sqliteTable("gmail_accounts", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  email: text("email").notNull(),
  status: text("status").notNull().default("connected"), // connected | disconnected
  lastSync: text("last_sync"), // ISO date or null
  imported: integer("imported", { mode: "boolean" }).notNull().default(false),
  encryptedAccessToken: text("encrypted_access_token"),
  encryptedRefreshToken: text("encrypted_refresh_token"),
  tokenExpiry: text("token_expiry"), // ISO timestamp (ms since epoch as string)
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const sourceDocuments = sqliteTable("source_documents", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  kind: text("kind").notNull(), // 'upload' | 'gmail-attachment' | 'gmail-message'
  filename: text("filename").notNull(),
  label: text("label").notNull(), // display name
  mimeType: text("mime_type"),
  sizeBytes: integer("size_bytes"),
  sha256: text("sha256"), // hex checksum for duplicate detection
  storagePath: text("storage_path"), // relative path within DATA_DIR/uploads/
  gmailAccountId: text("gmail_account_id"), // nullable, for gmail-sourced docs
  imported: integer("imported", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const importJobs = sqliteTable("import_jobs", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  label: text("label").notNull(),
  sourceType: text("source_type").notNull(),
  sourceId: text("source_id"),
  status: text("status").notNull().default("pending"),
  stageIndex: integer("stage_index").notNull().default(0),
  stageName: text("stage_name").notNull().default("Scanning source"),
  progress: integer("progress").notNull().default(0),
  claimsCreated: integer("claims_created").notNull().default(0),
  errorMessage: text("error_message"),
  startedAt: text("started_at"),
  completedAt: text("completed_at"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const claims = sqliteTable("claims", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  fingerprint: text("fingerprint").notNull(), // unique per-source dedup key
  title: text("title").notNull(),
  vendor: text("vendor").notNull().default(""),
  date: text("date").notNull(), // ISO date
  amountMinor: integer("amount_minor").notNull(), // cents
  suggestedCategory: text("suggested_category").notNull(),
  finalCategory: text("final_category"), // user override
  confidence: text("confidence").notNull().default("medium"), // high | medium | low
  status: text("status").notNull().default("unreviewed"), // unreviewed | accepted | rejected
  client: text("client").notNull().default(""), // gig reference (free text for now)
  tripId: text("trip_id"), // optional trip link
  businessPurpose: text("business_purpose").notNull().default(""),
  businessUsePercent: integer("business_use_percent").notNull().default(100),
  notes: text("notes").notNull().default(""),
  sourceDocumentId: text("source_document_id"), // link to source
  importJobId: text("import_job_id"), // link to job
  duplicateHintKey: text("duplicate_hint_key"), // for dedup matching
  claimType: text("claim_type").notNull().default("business"), // business | itemized
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const trips = sqliteTable("trips", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  key: text("key").notNull(), // e.g., 'lisbon_apr_2025'
  title: text("title").notNull(),
  origin: text("origin").notNull(),
  destination: text("destination").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  primaryPurpose: text("primary_purpose").notNull().default("mixed"), // business | personal | mixed
  businessDays: integer("business_days").notNull().default(0),
  personalDays: integer("personal_days").notNull().default(0),
  taxHomeMaintained: text("tax_home_maintained").notNull().default("unsure"), // yes | no | unsure
  duplicateLivingCosts: text("duplicate_living_costs").notNull().default("unsure"),
  notes: text("notes").notNull().default(""),
  status: text("status").notNull().default("needs-review"), // needs-review | mostly-clear | reviewed
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const evidence = sqliteTable("evidence", {
  id: text("id").primaryKey(),
  claimId: text("claim_id").notNull(),
  type: text("type").notNull(), // 'gmail' | 'upload'
  label: text("label").notNull(),
  kind: text("kind").notNull(), // 'receipt' | 'booking' | 'invoice' | 'statement' | 'reservation'
  sourceDocumentId: text("source_document_id"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const duplicateClusters = sqliteTable("duplicate_clusters", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  status: text("status").notNull().default("open"), // open | resolved | dismissed
  resolution: text("resolution"), // 'merged' | 'not-duplicates' | null
  resolvedAt: text("resolved_at"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const duplicateClusterMembers = sqliteTable("duplicate_cluster_members", {
  id: text("id").primaryKey(),
  clusterId: text("cluster_id").notNull(),
  claimId: text("claim_id").notNull(),
  score: integer("score").notNull(), // the pairwise score that linked this claim
  rationale: text("rationale").notNull(), // JSON array of rationale strings
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const searchIndex = sqliteTable("search_index", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  entityType: text("entity_type").notNull(), // 'claim' | 'evidence' | 'source_document'
  entityId: text("entity_id").notNull(),
  content: text("content").notNull(), // searchable text blob
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const evaluationResults = sqliteTable("evaluation_results", {
  id: text("id").primaryKey(),
  claimId: text("claim_id").notNull(),
  workspaceId: text("workspace_id").notNull(),
  rulesetVersion: text("ruleset_version").notNull(), // e.g., '2025-v1'
  taxYear: integer("tax_year").notNull(),
  jurisdiction: text("jurisdiction").notNull(), // 'federal' | 'ny' | 'nyc'
  category: text("category").notNull(),
  group: text("group_name").notNull(), // 'business' | 'itemized' | 'excluded'
  deductiblePercent: integer("deductible_percent").notNull(),
  deductibleMinor: integer("deductible_minor").notNull(),
  ruleStatus: text("rule_status").notNull(), // 'allow' | 'partial' | 'review' | 'blocked'
  effectiveStatus: text("effective_status").notNull(),
  explanation: text("explanation").notNull(),
  flags: text("flags").notNull().default("[]"), // JSON array of flag strings
  unresolvedFacts: text("unresolved_facts").notNull().default("[]"), // JSON array
  evaluatedAt: text("evaluated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const settings = sqliteTable("settings", {
  id: text("id").primaryKey(), // workspace_id or 'global'
  retainEmailBodies: integer("retain_email_bodies", { mode: "boolean" })
    .notNull()
    .default(true),
  retainEvidenceSnippets: integer("retain_evidence_snippets", {
    mode: "boolean",
  })
    .notNull()
    .default(true),
  localOnlyBanner: integer("local_only_banner", { mode: "boolean" })
    .notNull()
    .default(true),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});
