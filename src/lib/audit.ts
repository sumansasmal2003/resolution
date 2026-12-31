import { AuditLog } from "@/models/AuditLog";
import type { SessionPayload } from "./jwt";

interface LogAuditInput {
  actor: SessionPayload;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  changes?: Record<string, unknown>;
  ipAddress?: string;
}

export async function recordAuditLog(input: LogAuditInput): Promise<void> {
  try {
    await AuditLog.create({
      actorId: input.actor.userId,
      actorEmail: input.actor.email,
      actorRole: input.actor.role,
      action: input.action,
      targetCollection: input.targetCollection,
      targetId: input.targetId,
      summary: input.summary,
      changes: input.changes ?? {},
      ipAddress: input.ipAddress ?? "",
    });
  } catch (err) {
    console.error("[AUDIT_LOG_ERROR]", err);
  }
}
