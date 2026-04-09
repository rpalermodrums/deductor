import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { config } from "~/lib/config";
import { GoogleOAuthService } from "~/services/google-oauth";
import { GmailAccountService } from "~/services/gmail-account";
import { WorkspaceService } from "~/services/workspace";
import { AuditService } from "~/services/audit";

const callbackSchema = z.object({
  code: z.string(),
});

export const handleOAuthCallback = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => callbackSchema.parse(input))
  .handler(async ({ data }) => {
    const redirectUri = `http://localhost:${config.PORT}/auth/google/callback`;

    const tokens = await GoogleOAuthService.exchangeCode(
      data.code,
      redirectUri,
    );

    const email = await GoogleOAuthService.getUserEmail(tokens.accessToken);

    const workspace = WorkspaceService.getOrCreateDefault();
    const account = GmailAccountService.connect(workspace.id, email);

    GmailAccountService.saveTokens(account.id, tokens);

    AuditService.log({
      workspaceId: workspace.id,
      action: "gmail_account.oauth_connected",
      entityType: "gmail_account",
      entityId: account.id,
      detail: { email },
    });

    return { email };
  });
