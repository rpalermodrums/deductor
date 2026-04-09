/**
 * Rule definition types for the authoritative tax rules framework.
 *
 * These types define the declarative, composable rule system that will
 * eventually replace the parity evaluation engine. Rules are grouped
 * into Rulesets keyed by tax year and version.
 */

import type { Claim } from "~/services/claim";
import type { Trip } from "~/services/trip";
import type { Workspace } from "~/services/workspace";

// ---------------------------------------------------------------------------
// Context passed to every rule evaluation
// ---------------------------------------------------------------------------

export type RuleContext = {
  readonly claim: Claim;
  readonly trip?: Trip | null;
  readonly workspace: Workspace;
  readonly allClaims: readonly Claim[];
};

// ---------------------------------------------------------------------------
// Result returned by a single rule
// ---------------------------------------------------------------------------

export type RuleResult = {
  readonly ruleId: string;
  readonly ruleName: string;
  readonly jurisdiction: "federal" | "ny" | "nyc";
  readonly deductiblePercent: number;
  readonly ruleStatus: "allow" | "partial" | "review" | "blocked";
  readonly explanation: string;
  readonly flags: readonly string[];
  readonly unresolvedFacts: readonly string[];
};

// ---------------------------------------------------------------------------
// Rule definition
// ---------------------------------------------------------------------------

export type Rule = {
  readonly id: string;
  readonly name: string;
  readonly jurisdiction: "federal" | "ny" | "nyc";
  readonly applicableCategories: readonly string[] | "*"; // '*' means all
  readonly taxYear: number;
  readonly version: string;
  readonly evaluate: (ctx: RuleContext) => RuleResult;
};

// ---------------------------------------------------------------------------
// A versioned collection of rules for a given tax year
// ---------------------------------------------------------------------------

export type Ruleset = {
  readonly version: string;
  readonly taxYear: number;
  readonly rules: readonly Rule[];
};
