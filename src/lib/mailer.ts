import nodemailer, { type Transporter } from "nodemailer";
import type { Resolution } from "@/types/resolution";
import { getMotivationPrompt, getResolutionStats } from "@/lib/motivation";
import { signEmailActionToken } from "@/lib/emailTokens";

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true";
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error("Missing SMTP_HOST, SMTP_USER, or SMTP_PASS in .env.local");
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  return transporter;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export interface EscalationContext {
  pingNumber: number; // 1 = first ping today, 2+ = follow-ups
  minutesUntilEnd: number;
}

interface EscalatedCopy {
  badge: string;
  badgeBg: string;
  badgeColor: string;
  subjectTag: string;
  headline: string;
  body: string;
  emphasizeFallback: boolean;
}

function buildEscalatedCopy(
  resolution: Resolution,
  streak: number,
  fallbackPromptMessage: string,
  ctx: EscalationContext
): EscalatedCopy {
  // Phase 3: Final 60 minutes before daily endTime
  if (ctx.minutesUntilEnd <= 60) {
    const mins = Math.max(ctx.minutesUntilEnd, 1);
    return {
      badge: `Final Stretch · ${mins}m Left`,
      badgeBg: "#fef2f2",
      badgeColor: "#b91c1c",
      subjectTag: `Last ${mins}m`,
      headline:
        streak > 0
          ? `Protect your ${streak}-day streak before ${resolution.endTime}`
          : `Close out today before ${resolution.endTime}`,
      body: resolution.fallbackAction
        ? `Only ${mins} minutes left in today's window. Short on time? Do your minimum fallback right now ("${resolution.fallbackAction}") and keep the chain unbroken.`
        : `Only ${mins} minutes left in today's active window. Even a small session counts—finish today strong.`,
      emphasizeFallback: Boolean(resolution.fallbackAction),
    };
  }

  // Phase 1: First ping of the day
  if (ctx.pingNumber <= 1) {
    return {
      badge: "Daily Launch",
      badgeBg: "#eef2ff",
      badgeColor: "#3730a3",
      subjectTag: "Start Today",
      headline: "Lock in today's win early",
      body: fallbackPromptMessage,
      emphasizeFallback: false,
    };
  }

  // Phase 2: Mid-window follow-up pings
  if (ctx.pingNumber <= 3) {
    return {
      badge: `Check-In Nudge #${ctx.pingNumber}`,
      badgeBg: "#f1f5f9",
      badgeColor: "#334155",
      subjectTag: `Nudge #${ctx.pingNumber}`,
      headline: "Still time to claim today",
      body: resolution.fallbackAction
        ? `If the full routine feels heavy right now, drop the friction and use your fallback: "${resolution.fallbackAction}". Consistency beats perfection.`
        : "Momentum comes from showing up on ordinary days. Knock this out and clear your head for the rest of the day.",
      emphasizeFallback: Boolean(resolution.fallbackAction),
    };
  }

  // Phase 2B: Persistent later-window nudge
  return {
    badge: `Reminder #${ctx.pingNumber} · Don't Break the Chain`,
    badgeBg: "#fffbeb",
    badgeColor: "#b45309",
    subjectTag: "Don't Skip Today",
    headline: "Future you will thank you for 10 focused minutes",
    body: resolution.fallbackAction
      ? `You've had a busy day—use the 1-click fallback option below after completing "${resolution.fallbackAction}", or snooze for 2 hours if you're tied up.`
      : "Take a quick step right now so today ends as a completed tile on your grid.",
    emphasizeFallback: Boolean(resolution.fallbackAction),
  };
}

export async function sendResolutionReminderEmail(
  resolution: Resolution,
  todayKey: string,
  options?: { isTest?: boolean; escalation?: EscalationContext }
): Promise<void> {
  const isTest = Boolean(options?.isTest);
  const escalation: EscalationContext = options?.escalation ?? {
    pingNumber: 1,
    minutesUntilEnd: 240,
  };

  const stats = getResolutionStats(resolution, todayKey);
  const basePrompt = getMotivationPrompt(resolution, stats);
  const copy = buildEscalatedCopy(
    resolution,
    stats.currentStreak,
    basePrompt.message,
    escalation
  );

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/$/, "");

  const checkinToken = signEmailActionToken({
    resolutionId: resolution.id,
    dateKey: todayKey,
    action: "checkin",
  });
  const fallbackToken = signEmailActionToken({
    resolutionId: resolution.id,
    dateKey: todayKey,
    action: "fallback",
  });
  const snoozeToken = signEmailActionToken({
    resolutionId: resolution.id,
    dateKey: todayKey,
    action: "snooze",
    snoozeMinutes: 120,
  });

  const checkinUrl = `${appUrl}/api/email-action?token=${encodeURIComponent(
    checkinToken
  )}`;
  const fallbackUrl = `${appUrl}/api/email-action?token=${encodeURIComponent(
    fallbackToken
  )}`;
  const snoozeUrl = `${appUrl}/api/email-action?token=${encodeURIComponent(
    snoozeToken
  )}`;

  const subjectPrefix = isTest ? "[Test] " : "";
  const subject = `${subjectPrefix}[${copy.subjectTag}] Day ${stats.currentDayNumber}/${resolution.targetDays}: ${resolution.title}`;

  const html = `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <tr>
          <td style="padding:24px 28px;border-bottom:1px solid #f1f5f9;">
            <span style="display:inline-block;padding:4px 10px;background:${copy.badgeBg};color:${copy.badgeColor};border-radius:6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;">
              ${escapeHtml(copy.badge)}
            </span>
            <h1 style="margin:12px 0 4px;font-size:20px;line-height:1.3;color:#0f172a;">
              ${escapeHtml(resolution.title)}
            </h1>
            <p style="margin:0;font-size:13px;color:#64748b;">
              Day ${stats.currentDayNumber} of ${resolution.targetDays} &middot; ${stats.percentComplete}% Complete &middot; ${stats.currentStreak}-day streak
            </p>
          </td>
        </tr>

        <tr>
          <td style="padding:24px 28px;">
            <h2 style="margin:0 0 8px;font-size:15px;font-weight:700;color:#0f172a;">
              ${escapeHtml(copy.headline)}
            </h2>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
              ${escapeHtml(copy.body)}
            </p>

            ${
              resolution.whyStatement
                ? `<div style="margin:0 0 12px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:4px;">Your Why</div>
                    <div style="font-size:13px;color:#0f172a;">${escapeHtml(resolution.whyStatement)}</div>
                  </div>`
                : ""
            }

            ${
              resolution.fallbackAction
                ? `<div style="margin:0 0 20px;padding:12px 14px;background:${
                    copy.emphasizeFallback ? "#ecfdf5" : "#f8fafc"
                  };border:1px solid ${
                    copy.emphasizeFallback ? "#6ee7b7" : "#e2e8f0"
                  };border-radius:10px;">
                    <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:${
                      copy.emphasizeFallback ? "#047857" : "#64748b"
                    };margin-bottom:4px;">Minimum Fallback</div>
                    <div style="font-size:13px;color:${
                      copy.emphasizeFallback ? "#065f46" : "#0f172a"
                    };">${escapeHtml(resolution.fallbackAction)}</div>
                  </div>`
                : ""
            }

            <!-- One-Click Action Buttons -->
            <table cellpadding="0" cellspacing="0" style="width:100%;margin-top:4px;">
              <tr>
                <td style="padding-bottom:10px;">
                  <a href="${checkinUrl}" style="display:inline-block;padding:12px 20px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:600;">
                    &#10003; Mark Day ${stats.currentDayNumber} Complete
                  </a>
                </td>
              </tr>
              <tr>
                <td>
                  ${
                    resolution.fallbackAction
                      ? `<a href="${fallbackUrl}" style="display:inline-block;margin-right:8px;margin-bottom:8px;padding:9px 14px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;text-decoration:none;border-radius:8px;font-size:12px;font-weight:600;">
                          Done via Fallback
                        </a>`
                      : ""
                  }
                  <a href="${snoozeUrl}" style="display:inline-block;margin-right:8px;margin-bottom:8px;padding:9px 14px;background:#ffffff;color:#334155;border:1px solid #cbd5e1;text-decoration:none;border-radius:8px;font-size:12px;font-weight:600;">
                    Snooze 2 Hours
                  </a>
                  <a href="${appUrl}" style="display:inline-block;margin-bottom:8px;padding:9px 14px;background:#ffffff;color:#64748b;border:1px solid #e2e8f0;text-decoration:none;border-radius:8px;font-size:12px;font-weight:500;">
                    Open Dashboard
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <tr>
          <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #f1f5f9;font-size:12px;color:#64748b;">
            Window: ${escapeHtml(resolution.startTime)} &ndash; ${escapeHtml(resolution.endTime)} (${escapeHtml(resolution.timezone)}) &middot; Every ${resolution.reminderIntervalMinutes} mins until checked in.
          </td>
        </tr>
      </table>
    </body>
  </html>`;

  const mailer = getTransporter();
  await mailer.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: resolution.email,
    subject,
    html,
  });
}
