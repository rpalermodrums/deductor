/**
 * Self-employed adjustments service.
 *
 * Computes "above-the-line" adjustments that reduce AGI for
 * self-employed taxpayers. These are tracked separately from
 * Schedule C business deductions.
 *
 * All monetary values are in **cents** (minor units).
 * Results are screening estimates only -- not tax advice.
 */

import type { Workspace } from "~/services/workspace";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SEAdjustment = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly applicableWhen: string; // human-readable condition
  readonly estimatedAmount?: number; // cents, if calculable
  readonly status: "applicable" | "not-applicable" | "needs-review";
  readonly explanation: string;
};

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SE_TAX_INCOME_FACTOR = 0.9235; // 92.35% of net earnings
const SS_WAGE_BASE_2025 = 176_100_00; // Social Security wage base for 2025, in cents
const SS_TAX_RATE = 0.124;
const MEDICARE_TAX_RATE = 0.029;
const QBI_RATE = 0.20; // 20% of qualified business income
const QBI_SINGLE_THRESHOLD = 191_950_00; // cents — 2025 single/HoH phase-in start
const QBI_MFJ_THRESHOLD = 383_900_00; // cents — 2025 MFJ phase-in start

// ---------------------------------------------------------------------------
// SE tax helpers
// ---------------------------------------------------------------------------

/**
 * Compute the self-employment tax for a given net earnings amount (cents).
 * Returns SE tax in cents.
 */
function computeSETax(netEarningsMinor: number): number {
  const seIncome = Math.round(netEarningsMinor * SE_TAX_INCOME_FACTOR);
  const ssBase = Math.min(seIncome, SS_WAGE_BASE_2025);
  const ssTax = ssBase * SS_TAX_RATE;
  const medicareTax = seIncome * MEDICARE_TAX_RATE;
  return Math.round(ssTax + medicareTax);
}

/**
 * Net self-employment earnings = gross business income - Schedule C deductions.
 * Both values are in cents.
 */
function netSEEarningsMinor(
  grossBusinessIncomeMinor: number,
  totalScheduleCDeductionsMinor: number,
): number {
  return Math.max(0, grossBusinessIncomeMinor - totalScheduleCDeductionsMinor);
}

// ---------------------------------------------------------------------------
// Individual adjustment computations
// ---------------------------------------------------------------------------

function computeSETaxDeduction(
  workspace: Workspace,
  netEarnings: number,
): SEAdjustment {
  const isSelfEmployed = workspace.selfEmployed === "yes";

  if (!isSelfEmployed || netEarnings <= 0) {
    return {
      id: "se-tax-deduction",
      name: "SE Tax Deduction (50%)",
      description:
        "Deduct 50% of self-employment tax from gross income as an above-the-line adjustment.",
      applicableWhen: "Self-employed with positive net earnings",
      status: "not-applicable",
      explanation: isSelfEmployed
        ? "Net self-employment earnings are zero or negative."
        : "Not flagged as self-employed.",
    };
  }

  const seTax = computeSETax(netEarnings);
  const deduction = Math.round(seTax / 2);

  return {
    id: "se-tax-deduction",
    name: "SE Tax Deduction (50%)",
    description:
      "Deduct 50% of self-employment tax from gross income as an above-the-line adjustment.",
    applicableWhen: "Self-employed with positive net earnings",
    estimatedAmount: deduction,
    status: "applicable",
    explanation: `Estimated SE tax is ${formatCentsAsDollars(seTax)}. Half (${formatCentsAsDollars(deduction)}) is deductible above the line.`,
  };
}

function computeSEHealthInsurance(workspace: Workspace): SEAdjustment {
  const isSelfEmployed = workspace.selfEmployed === "yes";

  // We cannot determine health insurance premiums from the workspace,
  // so this always goes to needs-review when self-employed.
  if (!isSelfEmployed) {
    return {
      id: "se-health-insurance",
      name: "SE Health Insurance Deduction",
      description:
        "Self-employed individuals may deduct health, dental, and long-term care insurance premiums for themselves and dependents.",
      applicableWhen:
        "Self-employed, not eligible for employer-sponsored plan, and paying own premiums",
      status: "not-applicable",
      explanation: "Not flagged as self-employed.",
    };
  }

  return {
    id: "se-health-insurance",
    name: "SE Health Insurance Deduction",
    description:
      "Self-employed individuals may deduct health, dental, and long-term care insurance premiums for themselves and dependents.",
    applicableWhen:
      "Self-employed, not eligible for employer-sponsored plan, and paying own premiums",
    status: "needs-review",
    explanation:
      "You may be able to deduct health insurance premiums above the line. Confirm you are paying your own premiums and are not eligible for an employer-subsidized plan.",
  };
}

function computeQBIDeduction(
  workspace: Workspace,
  netEarnings: number,
): SEAdjustment {
  const isSelfEmployed = workspace.selfEmployed === "yes";

  if (!isSelfEmployed || netEarnings <= 0) {
    return {
      id: "qbi-deduction",
      name: "Qualified Business Income Deduction (199A)",
      description:
        "Up to 20% of qualified business income may be deductible for pass-through entities and sole proprietors.",
      applicableWhen: "Self-employed with positive qualified business income",
      status: "not-applicable",
      explanation: isSelfEmployed
        ? "Net self-employment earnings are zero or negative."
        : "Not flagged as self-employed.",
    };
  }

  // Determine income threshold based on filing status
  const filingStatus = workspace.filingStatus;
  const threshold =
    filingStatus === "mfj" ? QBI_MFJ_THRESHOLD : QBI_SINGLE_THRESHOLD;

  // grossBusinessIncome is stored in whole dollars in the DB
  const grossMinor = Number(workspace.grossBusinessIncome ?? 0) * 100;

  // QBI is a simplified estimate: 20% of net earnings
  // Full calculation requires taxable income which we don't have yet.
  const estimatedQBI = Math.round(netEarnings * QBI_RATE);

  if (grossMinor > threshold) {
    return {
      id: "qbi-deduction",
      name: "Qualified Business Income Deduction (199A)",
      description:
        "Up to 20% of qualified business income may be deductible for pass-through entities and sole proprietors.",
      applicableWhen: "Self-employed with positive qualified business income",
      estimatedAmount: estimatedQBI,
      status: "needs-review",
      explanation: `Gross business income exceeds the ${formatCentsAsDollars(threshold)} threshold for your filing status. The QBI deduction may be limited. Estimated at ${formatCentsAsDollars(estimatedQBI)} before phase-out rules.`,
    };
  }

  return {
    id: "qbi-deduction",
    name: "Qualified Business Income Deduction (199A)",
    description:
      "Up to 20% of qualified business income may be deductible for pass-through entities and sole proprietors.",
    applicableWhen: "Self-employed with positive qualified business income",
    estimatedAmount: estimatedQBI,
    status: "applicable",
    explanation: `Estimated QBI deduction of ${formatCentsAsDollars(estimatedQBI)} (20% of net SE earnings). Below the income threshold, so the full deduction should be available.`,
  };
}

function computeRetirementContributions(
  workspace: Workspace,
): SEAdjustment {
  const isSelfEmployed = workspace.selfEmployed === "yes";

  if (!isSelfEmployed) {
    return {
      id: "se-retirement",
      name: "Retirement Plan Contributions (SEP-IRA / Solo 401k)",
      description:
        "Self-employed individuals may deduct contributions to SEP-IRA or Solo 401(k) plans above the line.",
      applicableWhen:
        "Self-employed with a qualifying retirement plan and contributions made",
      status: "not-applicable",
      explanation: "Not flagged as self-employed.",
    };
  }

  // We cannot determine actual contributions from workspace data,
  // so this always goes to needs-review when self-employed.
  return {
    id: "se-retirement",
    name: "Retirement Plan Contributions (SEP-IRA / Solo 401k)",
    description:
      "Self-employed individuals may deduct contributions to SEP-IRA or Solo 401(k) plans above the line.",
    applicableWhen:
      "Self-employed with a qualifying retirement plan and contributions made",
    status: "needs-review",
    explanation:
      "If you contributed to a SEP-IRA or Solo 401(k), those contributions are deductible above the line. Gather your contribution records to calculate the deduction.",
  };
}

// ---------------------------------------------------------------------------
// Formatting helper
// ---------------------------------------------------------------------------

function formatCentsAsDollars(cents: number): string {
  const dollars = cents / 100;
  return `$${dollars.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ---------------------------------------------------------------------------
// Public service
// ---------------------------------------------------------------------------

export const SEAdjustmentsService = {
  /**
   * Compute all self-employment related above-the-line adjustments.
   *
   * @param workspace          The current workspace (profile data)
   * @param totalScheduleCDeductions  Total accepted Schedule C deductions in cents
   * @returns Array of SE adjustment items
   */
  compute(
    workspace: Workspace,
    totalScheduleCDeductions: number,
  ): readonly SEAdjustment[] {
    // grossBusinessIncome is stored in whole dollars; convert to cents
    const grossMinor = Number(workspace.grossBusinessIncome ?? 0) * 100;
    const netEarnings = netSEEarningsMinor(grossMinor, totalScheduleCDeductions);

    return [
      computeSETaxDeduction(workspace, netEarnings),
      computeSEHealthInsurance(workspace),
      computeQBIDeduction(workspace, netEarnings),
      computeRetirementContributions(workspace),
    ];
  },
} as const;
