import { google } from "googleapis";

export type GmailAttachment = {
  readonly filename: string;
  readonly mimeType: string;
  readonly size: number;
  readonly attachmentId: string;
};

export type GmailMessage = {
  readonly id: string;
  readonly threadId: string;
  readonly subject: string;
  readonly from: string;
  readonly date: string;
  readonly snippet: string;
  readonly bodyText?: string;
  readonly attachments: readonly GmailAttachment[];
};

type GmailHeader = {
  readonly name?: string | null;
  readonly value?: string | null;
};

type GmailPart = {
  readonly mimeType?: string | null;
  readonly filename?: string | null;
  readonly headers?: readonly GmailHeader[] | null;
  readonly body?: {
    readonly attachmentId?: string | null;
    readonly size?: number | null;
    readonly data?: string | null;
  } | null;
  readonly parts?: readonly GmailPart[] | null;
};

function createGmailClient(accessToken: string) {
  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({ access_token: accessToken });
  return google.gmail({ version: "v1", auth: oauth2Client });
}

function getHeader(
  headers: readonly GmailHeader[] | undefined | null,
  name: string,
): string {
  const header = headers?.find(
    (h) => h.name?.toLowerCase() === name.toLowerCase(),
  );
  return header?.value ?? "";
}

function decodeBase64Url(data: string): string {
  return Buffer.from(data, "base64url").toString("utf-8");
}

function extractBodyText(payload: GmailPart): string | undefined {
  // Direct body on the payload (non-multipart messages)
  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  // Walk multipart parts recursively
  if (payload.parts) {
    for (const part of payload.parts) {
      if (part.mimeType === "text/plain" && part.body?.data) {
        return decodeBase64Url(part.body.data);
      }
      if (part.parts) {
        const nested = extractBodyText(part);
        if (nested) return nested;
      }
    }
  }

  return undefined;
}

function extractAttachments(payload: GmailPart): GmailAttachment[] {
  const attachments: GmailAttachment[] = [];

  function walk(part: GmailPart): void {
    if (part.body?.attachmentId && part.filename) {
      attachments.push({
        filename: part.filename,
        mimeType: part.mimeType ?? "application/octet-stream",
        size: part.body.size ?? 0,
        attachmentId: part.body.attachmentId,
      });
    }
    if (part.parts) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  }

  walk(payload);
  return attachments;
}

function parseMessagePayload(
  id: string,
  threadId: string,
  snippet: string,
  payload: GmailPart,
): GmailMessage {
  const headers = payload.headers ?? [];
  const subject = getHeader(headers, "Subject");
  const from = getHeader(headers, "From");
  const date = getHeader(headers, "Date");
  const bodyText = extractBodyText(payload);
  const attachments = extractAttachments(payload);

  return {
    id,
    threadId,
    subject,
    from,
    date,
    snippet,
    ...(bodyText !== undefined ? { bodyText } : {}),
    attachments,
  };
}

export const GmailQueryService = {
  /**
   * List messages matching a Gmail search query.
   * Returns full message metadata (headers, snippet, attachments list).
   */
  async listMessages(
    accessToken: string,
    query: string,
    maxResults = 100,
  ): Promise<GmailMessage[]> {
    const gmail = createGmailClient(accessToken);

    // Step 1: list message IDs matching the query
    const listResponse = await gmail.users.messages.list({
      userId: "me",
      q: query,
      maxResults,
    });

    const messageRefs = listResponse.data.messages ?? [];
    if (messageRefs.length === 0) {
      return [];
    }

    // Step 2: fetch full metadata for each message
    const messages: GmailMessage[] = [];
    for (const ref of messageRefs) {
      if (!ref.id) continue;
      try {
        const msg = await this.getMessage(accessToken, ref.id);
        messages.push(msg);
      } catch {
        // Skip messages that fail to fetch (deleted, permission issues)
        continue;
      }
    }

    return messages;
  },

  /**
   * Get a single message with full content (headers, body, attachments).
   */
  async getMessage(
    accessToken: string,
    messageId: string,
  ): Promise<GmailMessage> {
    const gmail = createGmailClient(accessToken);

    const response = await gmail.users.messages.get({
      userId: "me",
      id: messageId,
      format: "full",
    });

    const { id, threadId, snippet, payload } = response.data;
    if (!id || !threadId || !payload) {
      throw new Error(
        `Incomplete message data for message ${messageId}`,
      );
    }

    return parseMessagePayload(
      id,
      threadId,
      snippet ?? "",
      payload as GmailPart,
    );
  },

  /**
   * Download a message attachment as a Buffer.
   */
  async getAttachment(
    accessToken: string,
    messageId: string,
    attachmentId: string,
  ): Promise<Buffer> {
    const gmail = createGmailClient(accessToken);

    const response = await gmail.users.messages.attachments.get({
      userId: "me",
      messageId,
      id: attachmentId,
    });

    const data = response.data.data;
    if (!data) {
      throw new Error(
        `Empty attachment data for message ${messageId}, attachment ${attachmentId}`,
      );
    }

    return Buffer.from(data, "base64url");
  },

  /**
   * Build a Gmail search query targeting financial/receipt emails.
   * Optionally constrained to messages after a given date.
   *
   * @param sinceDate — ISO date string (e.g. "2025-01-01") or YYYY/MM/DD
   */
  getFinancialQuery(sinceDate?: string): string {
    const subjectTerms = [
      "receipt",
      "invoice",
      "confirmation",
      "statement",
      "booking",
      "order",
      "payment",
    ];
    const subjectClause = `subject:(${subjectTerms.join(" OR ")})`;

    const parts = [subjectClause, "has:attachment"];

    if (sinceDate) {
      // Gmail expects after:YYYY/MM/DD
      const normalized = sinceDate.replace(/-/g, "/");
      parts.push(`after:${normalized}`);
    }

    return parts.join(" ");
  },
} as const;
