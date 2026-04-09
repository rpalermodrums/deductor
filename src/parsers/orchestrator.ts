import type { SourceDocument } from "~/services/source-document";
import type { ParseEnvelope } from "~/parsers/types";
import { FileStoreService } from "~/services/file-store";
import { routeDocument } from "~/parsers/router";

/**
 * Parse a source document by routing it to the appropriate parser.
 *
 * Returns null when no parser matches the document's MIME type,
 * or when the document has no storagePath.
 */
export async function parseDocument(
  doc: SourceDocument,
): Promise<ParseEnvelope | null> {
  if (!doc.storagePath) return null;

  const route = routeDocument(doc);
  if (!route) return null;

  const fileData = FileStoreService.read(doc.storagePath);
  return route.parserFn(doc, fileData);
}
