/**
 * Server-only transactional email templates for FixNear India.
 * All dynamic text is HTML-escaped to prevent injection.
 * Uses src/lib/email.server.ts which safely no-ops if RESEND_API_KEY is unset.
 */
import { sendEmail, type SendEmailResult } from "./email.server";

function escapeHtml(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapLayout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:20px 28px;background:#0f172a;color:#ffffff;">
          <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">FixNear <span style="font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#93c5fd;margin-left:4px;">INDIA</span></div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:#0f172a;">${escapeHtml(title)}</h1>
          ${bodyHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
          Sent by FixNear India. If you did not expect this email, you can safely ignore it.
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendTechnicianStatusEmail(input: {
  to: string;
  technicianName?: string | null;
  status: string;
  notes?: string | null;
}): Promise<SendEmailResult> {
  const name = input.technicianName?.trim() || "Technician";

  const copy: Record<string, { subject: string; heading: string; message: string }> = {
    active: {
      subject: "Your FixNear India technician account is approved!",
      heading: "Welcome aboard — you're approved",
      message: "Your application has been verified and activated. You can now view nearby jobs, accept repair requests, and respond to AMC opportunities.",
    },
    verified: {
      subject: "Your FixNear India profile is verified",
      heading: "Profile verified",
      message: "Your verification details have been approved by our team. You can now receive and accept repair jobs on FixNear India.",
    },
    rejected: {
      subject: "Update on your FixNear India technician application",
      heading: "Application not approved",
      message: "After reviewing your submission, we could not approve your technician application at this time.",
    },
    verification_required: {
      subject: "Action required: KYC documents needed — FixNear India",
      heading: "Additional verification required",
      message: "Our team needs updated KYC or verification documents before approving your technician profile. Please sign in and upload the requested files.",
    },
    suspended: {
      subject: "Your FixNear India technician account has been suspended",
      heading: "Account suspended",
      message: "Your technician account is currently suspended. Please contact support or your administrator for details.",
    },
  };

  const entry = copy[input.status];
  if (!entry) {
    return { sent: false, skipped: true, reason: `No email template for status ${input.status}` };
  }

  const notesBlock = input.notes?.trim()
    ? `<div style="margin:16px 0;padding:12px 16px;background:#f8fafc;border-left:3px solid #2563eb;border-radius:6px;font-size:14px;color:#334155;">
         <strong>Reviewer note:</strong><br/>${escapeHtml(input.notes.trim()).replace(/\n/g, "<br/>")}
       </div>`
    : "";

  const html = wrapLayout(
    entry.heading,
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;">Hi ${escapeHtml(name)},</p>
     <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(entry.message)}</p>
     ${notesBlock}`,
  );

  const text = `Hi ${name},\n\n${entry.message}${input.notes?.trim() ? `\n\nReviewer note: ${input.notes.trim()}` : ""}\n\n— FixNear India`;

  return sendEmail({ to: input.to, subject: entry.subject, html, text });
}

export async function sendRepairBookingConfirmationEmail(input: {
  to: string;
  customerName?: string | null;
  deviceLabel: string;
  city: string;
  pincode: string;
  preferredVisitTime?: string | null;
  requestId: string;
  amcAssigned?: boolean;
}): Promise<SendEmailResult> {
  const name = input.customerName?.trim() || "Customer";
  const subject = input.amcAssigned
    ? `AMC repair booked: ${input.deviceLabel}`
    : `Repair request received: ${input.deviceLabel}`;

  const heading = input.amcAssigned
    ? "Your AMC technician has been assigned"
    : "Your repair request is live";

  const intro = input.amcAssigned
    ? "We have logged your repair under your active AMC contract and notified your assigned technician."
    : "We have received your repair request and notified matching verified technicians in your service area.";

  const visitLine = input.preferredVisitTime
    ? `<li><strong>Preferred visit:</strong> ${escapeHtml(new Date(input.preferredVisitTime).toLocaleString("en-IN"))}</li>`
    : "";

  const html = wrapLayout(
    heading,
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;">Hi ${escapeHtml(name)},</p>
     <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(intro)}</p>
     <ul style="margin:12px 0;padding-left:20px;font-size:14px;line-height:1.8;color:#334155;">
       <li><strong>Equipment:</strong> ${escapeHtml(input.deviceLabel)}</li>
       <li><strong>Location:</strong> ${escapeHtml(input.city)} (${escapeHtml(input.pincode)})</li>
       ${visitLine}
       <li><strong>Reference ID:</strong> <code style="font-size:12px;">${escapeHtml(input.requestId)}</code></li>
     </ul>`,
  );

  const text = `Hi ${name},\n\n${intro}\nEquipment: ${input.deviceLabel}\nLocation: ${input.city} (${input.pincode})\nReference ID: ${input.requestId}\n\n— FixNear India`;

  return sendEmail({ to: input.to, subject, html, text });
}

export async function sendMatchedJobAlertEmail(input: {
  to: string | string[];
  deviceLabel: string;
  city: string;
  pincode?: string | null;
  issueSummary: string;
  priority?: string | null;
}): Promise<SendEmailResult> {
  const subject = `New repair job in ${input.city}: ${input.deviceLabel}`;
  const html = wrapLayout(
    "New matched repair job",
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;">A new repair request matching your service area and category is available on FixNear India.</p>
     <ul style="margin:12px 0;padding-left:20px;font-size:14px;line-height:1.8;color:#334155;">
       <li><strong>Equipment:</strong> ${escapeHtml(input.deviceLabel)}</li>
       <li><strong>Location:</strong> ${escapeHtml(input.city)}${input.pincode ? ` (${escapeHtml(input.pincode)})` : ""}</li>
       ${input.priority ? `<li><strong>Priority:</strong> ${escapeHtml(input.priority)}</li>` : ""}
     </ul>
     <p style="margin:12px 0 0;padding:12px 16px;background:#f8fafc;border-radius:8px;font-size:13px;line-height:1.5;color:#475569;">${escapeHtml(input.issueSummary.slice(0, 280))}</p>
     <p style="margin:16px 0 0;font-size:13px;color:#64748b;">Sign in to your Available Jobs queue to accept this job or send an offer.</p>`,
  );

  const text = `New matched repair job: ${input.deviceLabel} in ${input.city}${input.pincode ? ` (${input.pincode})` : ""}.\n\n${input.issueSummary.slice(0, 280)}\n\nOpen Available Jobs on FixNear India to accept or send an offer.`;

  return sendEmail({ to: input.to, subject, html, text });
}

export async function sendAdminEscalationEmail(input: {
  to: string[];
  senderName: string;
  senderEmail?: string | null;
  subject: string;
  message: string;
}): Promise<SendEmailResult> {
  if (!input.to.length) {
    return { sent: false, skipped: true, reason: "No admin recipient emails found" };
  }

  const emailSubject = `[Staff Escalation] ${input.subject}`;
  const html = wrapLayout(
    "New Sub-Admin escalation",
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;"><strong>From:</strong> ${escapeHtml(input.senderName)}${input.senderEmail ? ` (${escapeHtml(input.senderEmail)})` : ""}</p>
     <p style="margin:0 0 8px;font-size:14px;color:#0f172a;"><strong>Subject:</strong> ${escapeHtml(input.subject)}</p>
     <div style="margin:12px 0;padding:14px 16px;background:#f8fafc;border-left:3px solid #0284c7;border-radius:6px;font-size:14px;line-height:1.6;color:#334155;">
       ${escapeHtml(input.message).replace(/\n/g, "<br/>")}
     </div>
     <p style="margin:14px 0 0;font-size:13px;color:#64748b;">Open Admin Console → Admin Inbox to review and respond.</p>`,
  );

  const text = `Sub-Admin escalation from ${input.senderName}${input.senderEmail ? ` (${input.senderEmail})` : ""}\nSubject: ${input.subject}\n\n${input.message}`;

  return sendEmail({ to: input.to, subject: emailSubject, html, text });
}
