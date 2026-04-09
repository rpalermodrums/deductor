// ---------------------------------------------------------------------------
// Demo seed data — typed constants extracted from the prototype.
// These are used by the DemoAdapter to populate claims, trips, and evidence
// when running in demo mode.
// ---------------------------------------------------------------------------

/** Evidence entry attached to a seed claim. */
export type SeedEvidence = {
  readonly type: "gmail" | "upload";
  readonly label: string;
  readonly kind: string;
};

/** A single claim seed from the import library. */
export type ClaimSeed = {
  readonly fingerprint: string;
  readonly duplicateHintKey?: string;
  readonly date: string;
  readonly amountMinor: number;
  readonly title: string;
  readonly vendor: string;
  readonly suggestedCategory: string;
  readonly confidence: "high" | "medium" | "low";
  readonly client?: string;
  readonly status?: string;
  readonly tripKey?: string;
  readonly evidence: readonly SeedEvidence[];
  readonly businessPurpose?: string;
  readonly businessUsePercent?: number;
  readonly claimType?: "business" | "itemized";
  readonly notes?: string;
};

/** Trip seed from the trip library. */
export type TripSeed = {
  readonly key: string;
  readonly title: string;
  readonly origin: string;
  readonly destination: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly primaryPurpose: "business" | "personal" | "mixed";
  readonly businessDays: number;
  readonly personalDays: number;
  readonly taxHomeMaintained: "yes" | "no" | "unsure";
  readonly duplicateLivingCosts: "yes" | "no" | "unsure";
  readonly notes: string;
  readonly status: "needs-review" | "mostly-clear" | "reviewed";
};

/** Upload matcher definition with regex test and associated claim seeds. */
export type UploadMatcher = {
  readonly label: string;
  readonly test: RegExp;
  readonly seeds: readonly ClaimSeed[];
};

// ---------------------------------------------------------------------------
// TRIP_LIBRARY
// ---------------------------------------------------------------------------

export const TRIP_LIBRARY: Record<string, TripSeed> = {
  lisbon_apr_2025: {
    key: "lisbon_apr_2025",
    title: "NYC \u2192 Lisbon \u2192 NYC",
    origin: "NYC",
    destination: "Lisbon",
    startDate: "2025-04-02",
    endDate: "2025-04-18",
    primaryPurpose: "mixed",
    businessDays: 8,
    personalDays: 8,
    taxHomeMaintained: "unsure",
    duplicateLivingCosts: "unsure",
    notes:
      "Private stays + coworking. Need facts on maintained home base and duplicated living costs.",
    status: "needs-review",
  },
  sf_jul_2025: {
    key: "sf_jul_2025",
    title: "NYC \u2192 San Francisco \u2192 NYC",
    origin: "NYC",
    destination: "San Francisco",
    startDate: "2025-07-08",
    endDate: "2025-07-13",
    primaryPurpose: "business",
    businessDays: 4,
    personalDays: 1,
    taxHomeMaintained: "yes",
    duplicateLivingCosts: "yes",
    notes: "Client onsite week. Mostly clean travel facts.",
    status: "mostly-clear",
  },
  mexico_sep_2025: {
    key: "mexico_sep_2025",
    title: "NYC \u2192 Mexico City",
    origin: "NYC",
    destination: "Mexico City",
    startDate: "2025-09-03",
    endDate: "2025-10-01",
    primaryPurpose: "mixed",
    businessDays: 15,
    personalDays: 13,
    taxHomeMaintained: "yes",
    duplicateLivingCosts: "yes",
    notes:
      "Long stay with coworking and recurring lodging. Needs tighter allocation notes.",
    status: "needs-review",
  },
} as const;

// ---------------------------------------------------------------------------
// IMPORT_LIBRARY — Gmail seeds
// ---------------------------------------------------------------------------

const GMAIL_SEEDS: Record<string, readonly ClaimSeed[]> = {
  "me@gmail.com": [
    {
      fingerprint: "delta_receipt_lisbon_2025_04_02",
      duplicateHintKey: "dup_lisbon_flight",
      date: "2025-04-02",
      amountMinor: 41218,
      title: "Delta receipt \u2014 Lisbon",
      vendor: "Delta",
      suggestedCategory: "Flights / long-distance travel",
      confidence: "medium",
      client: "Gig A",
      tripKey: "lisbon_apr_2025",
      evidence: [
        { type: "gmail", label: "Email receipt from Delta", kind: "receipt" },
      ],
      businessPurpose: "",
      notes: "Imported from Gmail travel receipt bucket",
    },
    {
      fingerprint: "airbnb_lisbon_2025_04_03",
      date: "2025-04-03",
      amountMinor: 98250,
      title: "Airbnb reservation \u2014 Lisbon private stay",
      vendor: "Airbnb",
      suggestedCategory: "Lodging",
      confidence: "medium",
      client: "Gig A",
      tripKey: "lisbon_apr_2025",
      evidence: [
        { type: "gmail", label: "Airbnb booking confirmation", kind: "booking" },
      ],
      notes: "Needs trip review before acceptance",
    },
    {
      fingerprint: "sushi_nakazawa_2025_05_18",
      date: "2025-05-18",
      amountMinor: 12644,
      title: "Sushi Nakazawa",
      vendor: "Sushi Nakazawa",
      suggestedCategory: "Business meals",
      confidence: "medium",
      client: "Gig B",
      evidence: [
        { type: "gmail", label: "Reservation email", kind: "reservation" },
      ],
      notes: "Needs attendee and purpose note",
    },
    {
      fingerprint: "aws_2025_08_10",
      date: "2025-08-10",
      amountMinor: 8400,
      title: "Amazon Web Services",
      vendor: "AWS",
      suggestedCategory: "Software / SaaS",
      confidence: "high",
      client: "Shared",
      status: "accepted",
      evidence: [
        { type: "gmail", label: "AWS invoice", kind: "invoice" },
      ],
      notes: "Recurring dev infrastructure",
    },
    {
      fingerprint: "openai_api_2025_10_12",
      date: "2025-10-12",
      amountMinor: 5600,
      title: "OpenAI API credits",
      vendor: "OpenAI",
      suggestedCategory: "Software / SaaS",
      confidence: "high",
      client: "Gig B",
      status: "accepted",
      evidence: [
        { type: "gmail", label: "OpenAI receipt", kind: "invoice" },
      ],
    },
    {
      fingerprint: "donation_2025_11_22",
      date: "2025-11-22",
      amountMinor: 42000,
      title: "Charity donation receipt",
      vendor: "Code for All",
      suggestedCategory: "Charitable giving",
      confidence: "high",
      claimType: "itemized",
      status: "accepted",
      evidence: [
        { type: "gmail", label: "Donation receipt email", kind: "receipt" },
      ],
    },
  ],
  "consulting.alt@gmail.com": [
    {
      fingerprint: "wework_2025_03_14",
      date: "2025-03-14",
      amountMinor: 3800,
      title: "WeWork day pass",
      vendor: "WeWork",
      suggestedCategory: "Coworking / office space",
      confidence: "high",
      client: "Gig A",
      status: "accepted",
      evidence: [
        { type: "gmail", label: "WeWork receipt", kind: "receipt" },
      ],
    },
    {
      fingerprint: "lisboa_cowork_2025_04_05",
      date: "2025-04-05",
      amountMinor: 12000,
      title: "Second Home Lisboa coworking",
      vendor: "Second Home Lisboa",
      suggestedCategory: "Coworking / office space",
      confidence: "high",
      client: "Gig A",
      tripKey: "lisbon_apr_2025",
      status: "accepted",
      evidence: [
        { type: "gmail", label: "Coworking invoice", kind: "invoice" },
      ],
    },
    {
      fingerprint: "stripe_fees_2025_06_30",
      date: "2025-06-30",
      amountMinor: 23025,
      title: "Stripe processing fees",
      vendor: "Stripe",
      suggestedCategory: "Payment processing / platform fees",
      confidence: "high",
      client: "Gig B",
      status: "accepted",
      evidence: [
        { type: "gmail", label: "Stripe payout statement", kind: "statement" },
      ],
    },
    {
      fingerprint: "united_sf_2025_07_08",
      date: "2025-07-08",
      amountMinor: 52000,
      title: "United flight \u2014 SFO client week",
      vendor: "United",
      suggestedCategory: "Flights / long-distance travel",
      confidence: "medium",
      client: "Gig B",
      tripKey: "sf_jul_2025",
      evidence: [
        { type: "gmail", label: "United confirmation", kind: "receipt" },
      ],
      notes: "Likely deductible after trip review",
    },
    {
      fingerprint: "github_team_2025_09_01",
      date: "2025-09-01",
      amountMinor: 2100,
      title: "GitHub Team",
      vendor: "GitHub",
      suggestedCategory: "Software / SaaS",
      confidence: "high",
      client: "Gig A",
      status: "accepted",
      evidence: [
        { type: "gmail", label: "GitHub billing email", kind: "invoice" },
      ],
    },
    {
      fingerprint: "agoda_mexico_2025_09_03",
      date: "2025-09-03",
      amountMinor: 118440,
      title: "Agoda stay \u2014 Mexico City",
      vendor: "Agoda",
      suggestedCategory: "Lodging",
      confidence: "medium",
      client: "Gig A",
      tripKey: "mexico_sep_2025",
      evidence: [
        { type: "gmail", label: "Agoda confirmation", kind: "booking" },
      ],
    },
  ],
} as const;

// ---------------------------------------------------------------------------
// IMPORT_LIBRARY — Upload matchers
// ---------------------------------------------------------------------------

const UPLOAD_MATCHERS: readonly UploadMatcher[] = [
  {
    label: "Card statement parser",
    test: /(amex|chase|statement|card|visa|mastercard)/i,
    seeds: [
      {
        fingerprint: "amex_line_lisbon_delta_2025_04_02",
        duplicateHintKey: "dup_lisbon_flight",
        date: "2025-04-02",
        amountMinor: 41218,
        title: "Amex posted line \u2014 Delta",
        vendor: "AMEX / Delta",
        suggestedCategory: "Flights / long-distance travel",
        confidence: "medium",
        client: "Gig A",
        evidence: [
          { type: "upload", label: "Card statement line", kind: "statement" },
        ],
        notes: "Likely duplicate of airline receipt",
      },
      {
        fingerprint: "amex_line_sushi_2025_05_18",
        duplicateHintKey: "dup_sushi_meal",
        date: "2025-05-18",
        amountMinor: 12644,
        title: "Amex posted line \u2014 Sushi Nakazawa",
        vendor: "AMEX / Sushi Nakazawa",
        suggestedCategory: "Business meals",
        confidence: "medium",
        client: "Gig B",
        evidence: [
          { type: "upload", label: "Card statement line", kind: "statement" },
        ],
        notes: "Statement support for dinner claim",
      },
      {
        fingerprint: "tmobile_2025_06_20",
        date: "2025-06-20",
        amountMinor: 9600,
        title: "T-Mobile monthly bill",
        vendor: "T-Mobile",
        suggestedCategory: "Phone / internet",
        confidence: "medium",
        client: "Shared",
        businessUsePercent: 65,
        status: "accepted",
        evidence: [
          { type: "upload", label: "Phone statement", kind: "statement" },
        ],
      },
      {
        fingerprint: "spectrum_2025_06_20",
        date: "2025-06-20",
        amountMinor: 8900,
        title: "Spectrum Internet",
        vendor: "Spectrum",
        suggestedCategory: "Phone / internet",
        confidence: "medium",
        client: "Shared",
        businessUsePercent: 60,
        status: "accepted",
        evidence: [
          { type: "upload", label: "Internet bill", kind: "statement" },
        ],
      },
      {
        fingerprint: "ny_est_tax_2025_09_15",
        date: "2025-09-15",
        amountMinor: 380000,
        title: "NY estimated tax payment",
        vendor: "New York State",
        suggestedCategory: "State / local taxes paid",
        confidence: "high",
        claimType: "itemized",
        status: "accepted",
        evidence: [
          {
            type: "upload",
            label: "Statement payment line",
            kind: "statement",
          },
        ],
      },
    ],
  },
  {
    label: "Airbnb / booking export parser",
    test: /(airbnb|booking|hostelworld|agoda|lodging|stay)/i,
    seeds: [
      {
        fingerprint: "hotel_sf_2025_07_09",
        date: "2025-07-09",
        amountMinor: 67000,
        title: "Hotel SOMA \u2014 client week",
        vendor: "Hotel SOMA",
        suggestedCategory: "Lodging",
        confidence: "medium",
        client: "Gig B",
        tripKey: "sf_jul_2025",
        evidence: [
          { type: "upload", label: "Hotel folio PDF", kind: "folio" },
        ],
      },
      {
        fingerprint: "hostelworld_mexico_2025_09_18",
        date: "2025-09-18",
        amountMinor: 24250,
        title: "Hostelworld extension \u2014 Mexico City",
        vendor: "Hostelworld",
        suggestedCategory: "Lodging",
        confidence: "medium",
        client: "Gig A",
        tripKey: "mexico_sep_2025",
        evidence: [
          { type: "upload", label: "Booking PDF", kind: "booking" },
        ],
      },
    ],
  },
  {
    label: "Device receipt parser",
    test: /(apple|macbook|device|equipment|receipt)/i,
    seeds: [
      {
        fingerprint: "macbook_air_2025_06_11",
        date: "2025-06-11",
        amountMinor: 144900,
        title: "Apple MacBook Air",
        vendor: "Apple",
        suggestedCategory: "Devices / equipment",
        confidence: "medium",
        client: "Shared",
        businessUsePercent: 90,
        evidence: [
          { type: "upload", label: "Apple receipt PDF", kind: "receipt" },
        ],
        notes:
          "Review expense-now vs capitalization; demo defaults to current expense",
      },
    ],
  },
  {
    label: "Medical parser",
    test: /(medical|doctor|health|dental)/i,
    seeds: [
      {
        fingerprint: "doctor_copay_2025_02_08",
        date: "2025-02-08",
        amountMinor: 14000,
        title: "Doctor co-pay",
        vendor: "Downtown Medical",
        suggestedCategory: "Medical / dental",
        confidence: "high",
        claimType: "itemized",
        evidence: [
          { type: "upload", label: "Medical invoice", kind: "invoice" },
        ],
      },
    ],
  },
] as const;

// ---------------------------------------------------------------------------
// Combined IMPORT_LIBRARY export
// ---------------------------------------------------------------------------

export const IMPORT_LIBRARY = {
  gmail: GMAIL_SEEDS,
  uploadMatchers: UPLOAD_MATCHERS,
} as const;
