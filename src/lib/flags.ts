import { z } from "zod";

/**
 * Parses a string env var as a boolean.
 * Truthy values: "true", "1", "yes" (case-insensitive).
 * Everything else (including undefined / empty string) is false.
 */
const booleanEnv = (fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((val) => {
      if (val === undefined || val === "") return fallback;
      return ["true", "1", "yes"].includes(val.toLowerCase());
    });

const flagsSchema = z.object({
  DEMO_MODE: booleanEnv(true),
  REAL_UPLOADS: booleanEnv(false),
  REAL_GMAIL: booleanEnv(false),
  AUTHORITATIVE_TAX_RULES: booleanEnv(false),
});

export interface Flags {
  readonly demoMode: boolean;
  readonly realUploads: boolean;
  readonly realGmail: boolean;
  readonly authoritativeTaxRules: boolean;
}

let _flags: Flags | null = null;

function loadFlags(): Flags {
  if (_flags) return _flags;
  const result = flagsSchema.safeParse(
    typeof process !== "undefined" ? process.env : {},
  );
  if (!result.success) {
    const formatted = result.error.format();
    throw new Error(
      `Invalid feature-flag configuration:\n${JSON.stringify(formatted, null, 2)}`,
    );
  }
  const parsed = result.data;
  _flags = {
    demoMode: parsed.DEMO_MODE,
    realUploads: parsed.REAL_UPLOADS,
    realGmail: parsed.REAL_GMAIL,
    authoritativeTaxRules: parsed.AUTHORITATIVE_TAX_RULES,
  } as const;
  return _flags;
}

export const flags = new Proxy({} as Flags, {
  get(_target, prop: string) {
    return loadFlags()[prop as keyof Flags];
  },
});
