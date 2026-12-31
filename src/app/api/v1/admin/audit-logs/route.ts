import { requireAdmin } from "@/lib/admin-guard";
import { ok, handleApiError } from "@/lib/api-response";
import { AuditLog } from "@/models/AuditLog";

export async function GET(request: Request) {
  try {
    const guard = await requireAdmin(request);
    if (!guard.ok) return guard.response;

    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action") || "all";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = 20;

    const filter: Record<string, unknown> = {};
    if (action !== "all") {
      filter.action = action;
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    return ok({
      logs: logs.map((l) => ({
        id: l._id.toString(),
        actorEmail: l.actorEmail,
        actorRole: l.actorRole,
        action: l.action,
        targetCollection: l.targetCollection,
        targetId: l.targetId,
        summary: l.summary,
        changes: l.changes,
        ipAddress: l.ipAddress,
        createdAt: l.createdAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
