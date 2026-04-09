import { eq, and, sql } from "drizzle-orm";
import { google } from "googleapis";
import { getDb } from "~/db";
import { gmailAccounts } from "~/db/schema";
import { TokenEncryptionService } from "~/services/token-encryption";
import { config } from "~/lib/config";

export type GmailAccount = typeof gmailAccounts.$inferSelect;

export interface DecryptedTokens {
  accessToken: string;
  refreshToken: string;
  expiry: number;
}

export const GmailAccountService = {
  list(workspaceId: string): GmailAccount[] {
    const db = getDb();
    return db
      .select()
      .from(gmailAccounts)
      .where(eq(gmailAccounts.workspaceId, workspaceId))
      .all();
  },

  getById(id: string): GmailAccount | undefined {
    const db = getDb();
    return db
      .select()
      .from(gmailAccounts)
      .where(eq(gmailAccounts.id, id))
      .get();
  },

  connect(workspaceId: string, email: string): GmailAccount {
    const db = getDb();

    // Check if already connected for this workspace
    const existing = db
      .select()
      .from(gmailAccounts)
      .where(
        and(
          eq(gmailAccounts.workspaceId, workspaceId),
          eq(gmailAccounts.email, email),
        ),
      )
      .get();

    if (existing) {
      // Re-connect if previously disconnected
      if (existing.status === "disconnected") {
        db.update(gmailAccounts)
          .set({ status: "connected" })
          .where(eq(gmailAccounts.id, existing.id))
          .run();
        const updated = this.getById(existing.id);
        if (!updated) {
          throw new Error("Failed to reconnect Gmail account");
        }
        return updated;
      }
      return existing;
    }

    const id = crypto.randomUUID();
    db.insert(gmailAccounts)
      .values({
        id,
        workspaceId,
        email,
        status: "connected",
      })
      .run();

    const created = this.getById(id);
    if (!created) {
      throw new Error("Failed to create Gmail account record");
    }
    return created;
  },

  disconnect(id: string): void {
    const db = getDb();
    db.update(gmailAccounts)
      .set({
        status: "disconnected",
        encryptedAccessToken: null,
        encryptedRefreshToken: null,
        tokenExpiry: null,
      })
      .where(eq(gmailAccounts.id, id))
      .run();
  },

  markImported(id: string): void {
    const db = getDb();
    db.update(gmailAccounts)
      .set({ imported: true })
      .where(eq(gmailAccounts.id, id))
      .run();
  },

  updateLastSync(id: string): void {
    const db = getDb();
    db.update(gmailAccounts)
      .set({ lastSync: sql`(datetime('now'))` })
      .where(eq(gmailAccounts.id, id))
      .run();
  },

  saveTokens(
    accountId: string,
    tokens: { accessToken: string; refreshToken: string; expiry: number },
  ): void {
    const db = getDb();
    db.update(gmailAccounts)
      .set({
        encryptedAccessToken: TokenEncryptionService.encrypt(tokens.accessToken),
        encryptedRefreshToken: TokenEncryptionService.encrypt(
          tokens.refreshToken,
        ),
        tokenExpiry: String(tokens.expiry),
      })
      .where(eq(gmailAccounts.id, accountId))
      .run();
  },

  getDecryptedTokens(accountId: string): DecryptedTokens | null {
    const account = this.getById(accountId);
    if (
      !account ||
      !account.encryptedAccessToken ||
      !account.encryptedRefreshToken ||
      !account.tokenExpiry
    ) {
      return null;
    }

    return {
      accessToken: TokenEncryptionService.decrypt(account.encryptedAccessToken),
      refreshToken: TokenEncryptionService.decrypt(
        account.encryptedRefreshToken,
      ),
      expiry: Number(account.tokenExpiry),
    };
  },

  async refreshTokenIfNeeded(
    accountId: string,
  ): Promise<{ accessToken: string }> {
    const tokens = this.getDecryptedTokens(accountId);
    if (!tokens) {
      throw new Error("No tokens found for account");
    }

    // If the token is still valid for more than 60 seconds, return it as-is
    if (tokens.expiry > Date.now() + 60_000) {
      return { accessToken: tokens.accessToken };
    }

    // Token is expired or about to expire — refresh it
    const oauth2Client = new google.auth.OAuth2(
      config.GOOGLE_CLIENT_ID,
      config.GOOGLE_CLIENT_SECRET,
    );
    oauth2Client.setCredentials({ refresh_token: tokens.refreshToken });

    const { credentials } = await oauth2Client.refreshAccessToken();

    const newAccessToken = credentials.access_token;
    if (!newAccessToken) {
      throw new Error("Google token refresh did not return an access_token");
    }

    this.saveTokens(accountId, {
      accessToken: newAccessToken,
      refreshToken: tokens.refreshToken,
      expiry: credentials.expiry_date ?? Date.now() + 3_600_000,
    });

    return { accessToken: newAccessToken };
  },
} as const;
