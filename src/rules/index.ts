/**
 * Rules framework — public API.
 *
 * Re-exports the engine, adapter, types, and default ruleset for
 * convenient consumption by the rest of the application.
 */

export { RulesEngine } from "./engine";
export type { EvaluationResult } from "./engine";
export { evaluateWithRules } from "./adapter";
export type { AdapterContext } from "./adapter";
export { DEFAULT_RULESET_2025 } from "./rulesets/default-2025";
export { NY_NYC_LOCAL_RULES } from "./rulesets/ny-nyc-local";
export {
  evaluateLocalRules,
  evaluateLocalFlags,
} from "./rulesets/local-evaluation";
export type { LocalRuleResult } from "./rulesets/local-evaluation";
export type {
  Rule,
  Ruleset,
  RuleContext,
  RuleResult,
} from "./types";
