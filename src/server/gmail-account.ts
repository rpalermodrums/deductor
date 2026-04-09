import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GmailAccountService } from "~/services/gmail-account";
import { AuditService } from "~/services/audit";

const listSchema = z.object({
  workspaceId: z.string(),
});

const connectSchema = z.object({
  workspaceId: z.string(),
  email: z.string().email(),
});

const disconnectSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
});

export const listGmailAccounts = createServerFn({ method: "GET" })
  .inputValidator(listSchema)
  .handler(async ({ data }) => {
    return GmailAccountService.list(data.workspaceId);
  });

export const connectGmailAccount = createServerFn({ method: "POST" })
  .inputValidator(connectSchema)
  .handler(async ({ data }) => {
    const account = GmailAccountService.connect(data.workspaceId, data.email);
    AuditService.log({
      workspaceId: data.workspaceId,
      action: "gmail_account.connected",
      entityType: "gmail_account",
      entityId: account.id,
      detail: { email: account.email },
    });
    return account;
  });

export const disconnectGmailAccount = createServerFn({ method: "POST" })
  .inputValidator(disconnectSchema)
  .handler(async ({ data }) => {
    GmailAccountService.disconnect(data.id);
    AuditService.log({
      workspaceId: data.workspaceId,
      action: "gmail_account.disconnected",
      entityType: "gmail_account",
      entityId: data.id,
    });
    return { success: true };
  });
