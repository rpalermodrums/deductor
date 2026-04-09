import { google } from "googleapis";
import { config } from "~/lib/config";

export const GoogleOAuthService = {
  /**
   * Generate the OAuth authorization URL that redirects the user to
   * Google's consent screen for gmail.readonly access.
   */
  getAuthUrl(redirectUri: string): string {
    const oauth2Client = new google.auth.OAuth2(
      config.GOOGLE_CLIENT_ID,
      config.GOOGLE_CLIENT_SECRET,
      redirectUri,
    );
    return oauth2Client.generateAuthUrl({
      access_type: "offline",
      scope: ["https://www.googleapis.com/auth/gmail.readonly"],
      prompt: "consent",
    });
  },

  /**
   * Exchange the authorization code returned by Google for access/refresh tokens.
   */
  async exchangeCode(
    code: string,
    redirectUri: string,
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    expiry: number;
  }> {
    const oauth2Client = new google.auth.OAuth2(
      config.GOOGLE_CLIENT_ID,
      config.GOOGLE_CLIENT_SECRET,
      redirectUri,
    );
    const { tokens } = await oauth2Client.getToken(code);
    if (!tokens.access_token) {
      throw new Error("Google OAuth response missing access_token");
    }
    if (!tokens.refresh_token) {
      throw new Error("Google OAuth response missing refresh_token");
    }
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiry: tokens.expiry_date ?? Date.now() + 3600000,
    };
  },

  /**
   * Retrieve the authenticated user's email address from the Gmail API.
   */
  async getUserEmail(accessToken: string): Promise<string> {
    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({ access_token: accessToken });
    const gmail = google.gmail({ version: "v1", auth: oauth2Client });
    const profile = await gmail.users.getProfile({ userId: "me" });
    const email = profile.data.emailAddress;
    if (!email) {
      throw new Error("Gmail profile did not return an email address");
    }
    return email;
  },
} as const;
