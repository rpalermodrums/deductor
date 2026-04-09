// ---------------------------------------------------------------------------
// Workspace profile fixtures — representative taxpayer profiles.
//
// Each fixture represents a distinct taxpayer scenario for testing
// different rule evaluation paths (NYC resident vs non-resident,
// self-employed vs not, MCTD vs non-MCTD, etc.).
// ---------------------------------------------------------------------------

import type { ProfileFields } from "~/services/workspace";

/** A named workspace profile fixture with a description. */
export type WorkspaceProfileFixture = {
  readonly name: string;
  readonly description: string;
  readonly profile: ProfileFields;
};

export const FIXTURE_WORKSPACE_PROFILES: readonly WorkspaceProfileFixture[] = [
  {
    name: "NYC Freelancer (default)",
    description:
      "Self-employed NYC resident with moderate income. Standard test profile.",
    profile: {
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
    },
  },
  {
    name: "NY Non-NYC Resident",
    description:
      "Self-employed NY state resident outside NYC. Tests NY-only rules without NYC overlay.",
    profile: {
      taxYear: 2025,
      filingStatus: "single",
      selfEmployed: "yes",
      nyResidency: "resident",
      nycResidency: "non-resident",
      homeBase: "ny-outside-nyc",
      maintainedHomeBase: "yes",
      outsideUS: "none",
      homeOffice: "yes",
      businessInNYC: "no",
      businessInMCTD: "no",
      grossBusinessIncome: 95_000,
      mctdIncome: 0,
      notes: "Based in Westchester",
    },
  },
  {
    name: "Non-Resident (out of state)",
    description:
      "Self-employed non-resident who does some work in NYC. Tests non-resident allocation.",
    profile: {
      taxYear: 2025,
      filingStatus: "married-joint",
      selfEmployed: "yes",
      nyResidency: "non-resident",
      nycResidency: "non-resident",
      homeBase: "out-of-state",
      maintainedHomeBase: "yes",
      outsideUS: "none",
      homeOffice: "yes",
      businessInNYC: "yes",
      businessInMCTD: "yes",
      grossBusinessIncome: 200_000,
      mctdIncome: 60_000,
      notes: "Based in NJ, travels to NYC for client meetings",
    },
  },
  {
    name: "Digital Nomad",
    description:
      "Self-employed with significant time outside the US. Tests foreign travel and home base rules.",
    profile: {
      taxYear: 2025,
      filingStatus: "single",
      selfEmployed: "yes",
      nyResidency: "resident",
      nycResidency: "resident",
      homeBase: "nyc",
      maintainedHomeBase: "unsure",
      outsideUS: "significant",
      homeOffice: "no",
      businessInNYC: "yes",
      businessInMCTD: "yes",
      grossBusinessIncome: 150_000,
      mctdIncome: 50_000,
      notes: "Spends 4+ months abroad annually; home base maintenance unclear",
    },
  },
  {
    name: "Blank Slate",
    description:
      "Minimal profile with all defaults. Useful for testing onboarding flows.",
    profile: {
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
    },
  },
] as const;
