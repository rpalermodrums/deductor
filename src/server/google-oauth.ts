import { createServerFn } from "@tanstack/react-start";
import { config } from "~/lib/config";
import { flags } from "~/lib/flags";
import { GoogleOAuthService } from "~/services/google-oauth";

/**
 * Returns whether real Google OAuth is available (credentials configured + flag on).
 * Safe to call from the client to decide which connect flow to show.
 */
export const getGoogleOAuthStatus = createServerFn({ method: "GET" }).handler(
  async () => {
    const credentialsConfigured =
      !!config.GOOGLE_CLIENT_ID && !!config.GOOGLE_CLIENT_SECRET;
    return {
      available: flags.realGmail && credentialsConfigured,
    };
  },
);

/**
 * Generate the Google OAuth consent URL. Throws if credentials are missing.
 */
export const startGoogleOAuth = createServerFn({ method: "GET" }).handler(
  async () => {
    if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) {
      throw new Error("Google OAuth credentials not configured");
    }
    const redirectUri = `http://localhost:${config.PORT}/auth/google/callback`;
    const authUrl = GoogleOAuthService.getAuthUrl(redirectUri);
    return { authUrl };
  },
);
