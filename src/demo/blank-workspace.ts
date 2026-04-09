import { eq } from "drizzle-orm";
import { getDb } from "~/db";
import {
  gmailAccounts,
  importJobs,
  auditEvents,
  settings,
} from "~/db/schema";
import { EvidenceService } from "~/services/evidence";
import { ClaimService } from "~/services/claim";
import { TripService } from "~/services/trip";
import { SourceDocumentService } from "~/services/source-document";
import { GigService } from "~/services/gig";
import { WorkspaceService } from "~/services/workspace";
import { AuditService } from "~/services/audit";
import { SettingsService } from "~/services/settings";

// ---------------------------------------------------------------------------
// resetToBlank
// ---------------------------------------------------------------------------

/**
 * Delete all user data for a workspace and reset it to a clean default state.
 *
 * Order matters: evidence must be deleted before claims (FK-like dependency),
 * and claims before trips (tripId references).
 */
export function resetToBlank(workspaceId: string): void {
  const db = getDb();

  // 1. Evidence (depends on claims)
  EvidenceService.deleteByWorkspace(workspaceId);

  // 2. Claims
  ClaimService.deleteByWorkspace(workspaceId);

  // 3. Trips
  TripService.deleteByWorkspace(workspaceId);

  // 4. Source documents
  SourceDocumentService.deleteByWorkspace(workspaceId);

  // 5. Gigs
  GigService.deleteByWorkspace(workspaceId);

  // 6. Gmail accounts (no service-level deleteByWorkspace — use DB directly)
  db.delete(gmailAccounts)
    .where(eq(gmailAccounts.workspaceId, workspaceId))
    .run();

  // 7. Import jobs
  db.delete(importJobs)
    .where(eq(importJobs.workspaceId, workspaceId))
    .run();

  // 8. Audit events
  db.delete(auditEvents)
    .where(eq(auditEvents.workspaceId, workspaceId))
    .run();

  // 9. Settings
  db.delete(settings).where(eq(settings.id, workspaceId)).run();

  // 10. Reset workspace profile to defaults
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
    businessInNYC: "unsure",
    businessInMCTD: "unsure",
    grossBusinessIncome: 0,
    mctdIncome: 0,
    notes: "",
  });

  // 11. Re-create default settings
  SettingsService.getOrCreate(workspaceId);

  // 12. Log the reset (this is the first audit event in the clean workspace)
  AuditService.log({
    workspaceId,
    action: "workspace.reset_to_blank",
    entityType: "workspace",
    entityId: workspaceId,
  });
}
