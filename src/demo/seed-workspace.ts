import { TRIP_LIBRARY } from "./seed-data";
import { DemoAdapter } from "./adapter";
import { WorkspaceService } from "~/services/workspace";
import { GmailAccountService } from "~/services/gmail-account";
import { GigService } from "~/services/gig";
import { ImportJobService } from "~/services/import-job";
import { SettingsService } from "~/services/settings";
import { AuditService } from "~/services/audit";
import { TripService } from "~/services/trip";

// ---------------------------------------------------------------------------
// Demo account definitions
// ---------------------------------------------------------------------------

const DEMO_GMAIL_ACCOUNTS = [
  { email: "me@gmail.com", label: "me@gmail.com import" },
  {
    email: "consulting.alt@gmail.com",
    label: "consulting.alt@gmail.com import",
  },
] as const;

const DEMO_GIGS = [
  { name: "Design Freelancing", clientName: "Gig A" },
  { name: "Consulting Projects", clientName: "Gig B" },
] as const;

const DEMO_TRIP_KEYS = [
  "lisbon_apr_2025",
  "sf_jul_2025",
  "mexico_sep_2025",
] as const;

// ---------------------------------------------------------------------------
// seedDemoWorkspace
// ---------------------------------------------------------------------------

/**
 * Populate a workspace with the full demo dataset: profile, gigs, trips,
 * Gmail accounts, claims, evidence, import jobs, and settings.
 *
 * Expects the workspace to already exist (and ideally be blank).
 */
export function seedDemoWorkspace(workspaceId: string): void {
  // 1. Set workspace profile to demo defaults
  WorkspaceService.updateProfile(workspaceId, {
    taxYear: 2025,
    filingStatus: "single",
    selfEmployed: "yes",
    nyResidency: "resident",
    nycResidency: "resident",
    homeBase: "nyc",
    maintainedHomeBase: "yes",
    outsideUS: "none",
    homeOffice: "unknown",
    businessInNYC: "yes",
    businessInMCTD: "yes",
    grossBusinessIncome: 120_000,
    mctdIncome: 80_000,
    notes: "",
  });

  // 2. Create demo gigs
  for (const gig of DEMO_GIGS) {
    GigService.create(workspaceId, {
      name: gig.name,
      clientName: gig.clientName,
    });
  }

  // 3. Seed trips from TRIP_LIBRARY
  for (const tripKey of DEMO_TRIP_KEYS) {
    const template = TRIP_LIBRARY[tripKey];
    if (!template) continue;

    // Only create if not already present (the adapter's ensureTrip also
    // checks, but seeding trips upfront keeps ordering predictable).
    const existing = TripService.getByKey(workspaceId, tripKey);
    if (!existing) {
      TripService.create({
        workspaceId,
        key: template.key,
        title: template.title,
        origin: template.origin,
        destination: template.destination,
        startDate: template.startDate,
        endDate: template.endDate,
        primaryPurpose: template.primaryPurpose,
        businessDays: template.businessDays,
        personalDays: template.personalDays,
        taxHomeMaintained: template.taxHomeMaintained,
        duplicateLivingCosts: template.duplicateLivingCosts,
        notes: template.notes,
        status: template.status,
      });
    }
  }

  // 4. Connect Gmail accounts and seed their imports
  let totalClaimsCreated = 0;

  for (const acct of DEMO_GMAIL_ACCOUNTS) {
    const gmailAccount = GmailAccountService.connect(
      workspaceId,
      acct.email,
    );

    const result = DemoAdapter.seedGmailImport(workspaceId, acct.email);
    totalClaimsCreated += result.claimsCreated;

    // Mark as imported
    GmailAccountService.markImported(gmailAccount.id);
    GmailAccountService.updateLastSync(gmailAccount.id);

    // 5. Create a completed import job for each account
    const job = ImportJobService.create({
      workspaceId,
      label: acct.label,
      sourceType: "gmail",
      sourceId: gmailAccount.id,
    });
    ImportJobService.markRunning(job.id);
    ImportJobService.markCompleted(job.id, result.claimsCreated);
  }

  // 6. Create settings with defaults
  SettingsService.getOrCreate(workspaceId);

  // 7. Log audit events for the seeding
  AuditService.log({
    workspaceId,
    action: "demo.seeded",
    entityType: "workspace",
    entityId: workspaceId,
    detail: {
      gmailAccounts: DEMO_GMAIL_ACCOUNTS.length,
      gigs: DEMO_GIGS.length,
      trips: DEMO_TRIP_KEYS.length,
      claimsCreated: totalClaimsCreated,
    },
  });
}
