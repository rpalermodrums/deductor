import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SourceDocumentService } from "~/services/source-document";
import { FileStoreService } from "~/services/file-store";
import { AuditService } from "~/services/audit";

const uploadFileSchema = z.object({
  workspaceId: z.string(),
  filename: z.string().min(1),
  label: z.string().min(1),
  mimeType: z.string().optional(),
  /** Base64-encoded file data */
  dataBase64: z.string(),
});

const listSourceDocumentsSchema = z.object({
  workspaceId: z.string(),
});

const deleteSourceDocumentSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
});

export const uploadFile = createServerFn({ method: "POST" })
  .inputValidator(uploadFileSchema)
  .handler(async ({ data }) => {
    const fileBuffer = Buffer.from(data.dataBase64, "base64");

    // Write file to local store
    const { storagePath, sha256, sizeBytes } = FileStoreService.write(
      data.filename,
      fileBuffer,
    );

    // Check for duplicate by checksum within this workspace
    const existing = SourceDocumentService.findByChecksum(
      data.workspaceId,
      sha256,
    );
    if (existing) {
      // Clean up the newly written file since a duplicate exists
      FileStoreService.delete(storagePath);
      return { document: existing, duplicate: true };
    }

    // Create source document record
    const document = SourceDocumentService.create({
      workspaceId: data.workspaceId,
      kind: "upload",
      filename: data.filename,
      label: data.label,
      mimeType: data.mimeType,
      sizeBytes,
      sha256,
      storagePath,
    });

    AuditService.log({
      workspaceId: data.workspaceId,
      action: "sourceDocument.uploaded",
      entityType: "sourceDocument",
      entityId: document.id,
      detail: { filename: data.filename, sizeBytes },
    });

    return { document, duplicate: false };
  });

export const listSourceDocuments = createServerFn({ method: "GET" })
  .inputValidator(listSourceDocumentsSchema)
  .handler(async ({ data }) => {
    return SourceDocumentService.list(data.workspaceId);
  });

export const deleteSourceDocument = createServerFn({ method: "POST" })
  .inputValidator(deleteSourceDocumentSchema)
  .handler(async ({ data }) => {
    const doc = SourceDocumentService.getById(data.id);
    if (doc?.storagePath) {
      FileStoreService.delete(doc.storagePath);
    }

    SourceDocumentService.delete(data.id);

    AuditService.log({
      workspaceId: data.workspaceId,
      action: "sourceDocument.deleted",
      entityType: "sourceDocument",
      entityId: data.id,
      detail: doc ? { filename: doc.filename } : undefined,
    });

    return { success: true };
  });
