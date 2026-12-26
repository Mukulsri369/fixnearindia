/**
 * Server-only transactional email helper backed by the Resend REST API.
 * Import ONLY inside server handlers or other *.server.ts modules so
 * RESEND_API_KEY is never bundled into client code.
 */

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
  from?: string;
}

export interface SendEmailResult {
  sent: boolean;
  skipped?: boolean;
  id?: string;
  reason?: string;
  error?: string;
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = (input.from ?? process.env.RESEND_FROM_EMAIL)?.trim();

  if (!apiKey) {
    console.info("[Email] RESEND_API_KEY is not configured; skipping outbound email.");
    return { sent: false, skipped: true, reason: "RESEND_API_KEY not configured" };
  }

  if (!from) {
    console.info("[Email] RESEND_FROM_EMAIL is not configured; skipping outbound email.");
    return { sent: false, skipped: true, reason: "RESEND_FROM_EMAIL not configured" };
  }

  const recipients = (Array.isArray(input.to) ? input.to : [input.to])
    .map((addr) => addr.trim())
    .filter((addr) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr));

  if (recipients.length === 0) {
    return { sent: false, error: "At least one valid recipient email address is required." };
  }

  const subject = input.subject.trim();
  if (!subject) {
    return { sent: false, error: "Email subject is required." };
  }

  if (!input.html && !input.text) {
    return { sent: false, error: "Email body (html or text) is required." };
  }

  const payload: Record<string, unknown> = {
    from,
    to: recipients,
    subject,
  };
  if (input.html) payload.html = input.html;
  if (input.text) payload.text = input.text;
  if (input.replyTo?.trim()) payload.reply_to = input.replyTo.trim();

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error(`[Email] Resend API error (${response.status}): ${errorText.slice(0, 300)}`);
      return {
        sent: false,
        error: `Resend API request failed with status ${response.status}`,
      };
    }

    const data = (await response.json().catch(() => ({}))) as { id?: string };
    return { sent: true, id: data.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Network error sending email";
    console.error(`[Email] Failed to send email via Resend: ${message}`);
    return { sent: false, error: message };
  }
}
