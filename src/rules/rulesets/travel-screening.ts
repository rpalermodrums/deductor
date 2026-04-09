/**
 * Travel screening rules — FEIE eligibility and itinerant-risk flags.
 *
 * TRV-03: These Rule objects wrap the TravelScreeningService so the
 * results can participate in the rules framework. They evaluate at the
 * workspace level (not per-claim), using the wildcard category matcher
 * and returning advisory flags rather than deductibility percentages.
 */

import type { Rule, RuleContext, RuleResult } from "../types";
import { TravelScreeningService } from "~/services/travel-screening";
import { TripService } from "~/services/trip";

// ---------------------------------------------------------------------------
// FEIE screening rule
// ---------------------------------------------------------------------------

const feieScreeningRule: Rule = {
  id: "trv-feie-screening",
  name: "FEIE / foreign-presence screening",
  jurisdiction: "federal",
  applicableCategories: "*",
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const trips = TripService.list(ctx.workspace.id);
    const { feieScreening } = TravelScreeningService.screen(
      ctx.workspace,
      trips,
    );

    const flags: string[] = [];
    if (feieScreening.triggered) {
      flags.push("feie-screening-triggered");
    }
    if (feieScreening.status === "likely") {
      flags.push("feie-likely");
    }

    return {
      ruleId: "trv-feie-screening",
      ruleName: "FEIE / foreign-presence screening",
      jurisdiction: "federal",
      deductiblePercent: 100, // screening rule — does not reduce deductibility
      ruleStatus: feieScreening.triggered ? "review" : "allow",
      explanation: feieScreening.explanation,
      flags,
      unresolvedFacts: feieScreening.status === "possible"
        ? ["Verify whether a qualifying 12-month period with 330+ foreign days exists."]
        : [],
    };
  },
};

// ---------------------------------------------------------------------------
// Itinerant risk rule
// ---------------------------------------------------------------------------

const itinerantRiskRule: Rule = {
  id: "trv-itinerant-risk",
  name: "Itinerant / no-fixed-tax-home risk",
  jurisdiction: "federal",
  applicableCategories: "*",
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const trips = TripService.list(ctx.workspace.id);
    const { itinerantRisk } = TravelScreeningService.screen(
      ctx.workspace,
      trips,
    );

    const flags: string[] = [];
    if (itinerantRisk.triggered) {
      flags.push("itinerant-risk");
    }
    if (itinerantRisk.status === "warning") {
      flags.push("itinerant-warning");
    }

    return {
      ruleId: "trv-itinerant-risk",
      ruleName: "Itinerant / no-fixed-tax-home risk",
      jurisdiction: "federal",
      deductiblePercent: itinerantRisk.status === "warning" ? 0 : 100,
      ruleStatus:
        itinerantRisk.status === "warning"
          ? "blocked"
          : itinerantRisk.status === "review"
            ? "review"
            : "allow",
      explanation: itinerantRisk.explanation,
      flags,
      unresolvedFacts: itinerantRisk.triggered
        ? ["Confirm whether the taxpayer maintained a fixed tax home during the tax year."]
        : [],
    };
  },
};

// ---------------------------------------------------------------------------
// Exported collection
// ---------------------------------------------------------------------------

export const TRAVEL_SCREENING_RULES: readonly Rule[] = [
  feieScreeningRule,
  itinerantRiskRule,
];
