/**
 * Tax constants for local-flag computations.
 *
 * These are versioned so that future tax-year expansions can coexist.
 * All monetary values are in **whole dollars** unless noted otherwise.
 */
export const TAX_CONSTANTS = {
  version: "2025-v1",
  federal: {
    standardDeduction: {
      single: 15700,
      mfs: 15700,
      mfj: 31500,
      hoh: 23625,
    },
  },
  ny: {
    standardDeduction: {
      single: 8000,
      mfs: 8000,
      mfj: 16050,
      hoh: 11200,
      qss: 16050,
    },
  },
  nyc: {
    ubtThreshold: 95000,
    ubtRate: 0.04,
  },
  mctmt: {
    threshold: 50000,
    rateZone1: 0.006,
    rateZone2: 0.0034,
  },
} as const;

export type FilingStatus = keyof typeof TAX_CONSTANTS.federal.standardDeduction;
export type NYFilingStatus = keyof typeof TAX_CONSTANTS.ny.standardDeduction;
