import { createFileRoute, redirect } from "@tanstack/react-router";
import { handleOAuthCallback } from "~/server/google-oauth-callback";

export const Route = createFileRoute("/auth/google/callback")({
  validateSearch: (search: Record<string, unknown>) => ({
    code: (search.code as string) ?? "",
    error: (search.error as string) ?? "",
  }),

  beforeLoad: async ({ search }) => {
    if (search.error) {
      throw redirect({
        to: "/sources",
        search: { oauthError: search.error, oauthSuccess: "" },
      });
    }

    if (!search.code) {
      throw redirect({
        to: "/sources",
        search: {
          oauthError: "No authorization code received",
          oauthSuccess: "",
        },
      });
    }

    try {
      const result = await handleOAuthCallback({ data: { code: search.code } });

      throw redirect({
        to: "/sources",
        search: { oauthSuccess: result.email, oauthError: "" },
      });
    } catch (err) {
      if (
        err instanceof Response ||
        (err && typeof err === "object" && "to" in err)
      ) {
        throw err;
      }

      const message =
        err instanceof Error ? err.message : "OAuth exchange failed";

      throw redirect({
        to: "/sources",
        search: { oauthError: message, oauthSuccess: "" },
      });
    }
  },

  component: OAuthCallbackPage,
});

function OAuthCallbackPage() {
  return (
    <div style={{ padding: 40, textAlign: "center" }}>
      <p>
        Processing Google authentication... You should be redirected shortly.
      </p>
    </div>
  );
}
