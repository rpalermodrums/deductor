import { z } from "zod";

const envSchema = z.object({
  DATA_DIR: z.string().default(""),
  PORT: z.coerce.number().int().positive().default(3000),
  OPENAI_API_KEY: z.string().default(""),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
});

export type Config = z.infer<typeof envSchema>;

const CLIENT_DEFAULTS: Config = {
  DATA_DIR: "",
  PORT: 3000,
  OPENAI_API_KEY: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
};

let _config: Config | null = null;

function isServer(): boolean {
  return (
    typeof globalThis.process !== "undefined" &&
    !!globalThis.process.versions?.node
  );
}

function loadConfig(): Config {
  if (_config) return _config;

  if (!isServer()) {
    _config = CLIENT_DEFAULTS;
    return _config;
  }

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const formatted = result.error.format();
    throw new Error(
      `Invalid environment configuration:\n${JSON.stringify(formatted, null, 2)}`,
    );
  }
  const parsed = result.data;
  if (!parsed.DATA_DIR) {
    // Resolve home directory at runtime without top-level node: imports
    const home =
      process.env.HOME || process.env.USERPROFILE || "/tmp";
    parsed.DATA_DIR = `${home}/.deduction-finder`;
  }
  _config = parsed;
  return _config;
}

export const config = new Proxy(CLIENT_DEFAULTS as Config, {
  get(_target, prop: string) {
    return loadConfig()[prop as keyof Config];
  },
});
