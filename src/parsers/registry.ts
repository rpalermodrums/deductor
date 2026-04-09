import type { ParserFn } from "~/parsers/types";

/**
 * Central parser registry.
 *
 * Stub parsers are registered at module load time. Real parser implementations
 * (ING-04 through ING-07) can later call `registerParser` to replace stubs.
 */
const parsers = new Map<string, ParserFn>();

export function registerParser(id: string, fn: ParserFn): void {
  parsers.set(id, fn);
}

export function getParser(id: string): ParserFn | undefined {
  return parsers.get(id);
}

export function listParserIds(): readonly string[] {
  return [...parsers.keys()];
}
