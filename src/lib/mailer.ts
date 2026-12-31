import nodemailer, { type Transporter } from "nodemailer";

let cachedTransporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (cachedTransporter) return cachedTransporter;

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error("Missing SMTP configuration in environment variables.");
  }

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === "true",
    auth: { user, pass },
  });

  return cachedTransporter;
}

export interface EmailAttachment {
  filename: string;
  content: Buffer | Uint8Array;
  contentType?: string;
}

export interface SendEmailOptions {
  to: string;
  subject: string;
  heading: string;
  bodyHtml: string;
  text?: string;
  attachments?: EmailAttachment[];
}

export async function sendEmail({
  to,
  subject,
  heading,
  bodyHtml,
  text,
  attachments,
}: SendEmailOptions): Promise<void> {
  const appName = process.env.NEXT_PUBLIC_APP_NAME || "ServiceHub";
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f4f4f5; padding: 32px 16px;">
      <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 12px; padding: 32px;">
        <p style="margin: 0 0 8px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #2563eb;">
          ${appName}
        </p>
        <h1 style="margin: 0 0 16px; font-size: 20px; font-weight: 700; color: #09090b;">
          ${heading}
        </h1>
        <div style="font-size: 14px; line-height: 1.6; color: #3f3f46;">
          ${bodyHtml}
        </div>
        <hr style="margin: 28px 0 16px; border: none; border-top: 1px solid #e4e4e7;" />
        <p style="margin: 0; font-size: 12px; color: #71717a;">
          This is an automated message from ${appName}. Please do not reply directly.
        </p>
      </div>
    </div>
  `;

  const transporter = getTransporter();
  await transporter.sendMail({
    from,
    to,
    subject,
    html,
    text: text ?? `${heading}\n\n${bodyHtml.replace(/<[^>]+>/g, "")}`,
    attachments: attachments?.map((att) => ({
      filename: att.filename,
      content: Buffer.from(att.content),
      contentType: att.contentType ?? "application/pdf",
    })),
  });
}
