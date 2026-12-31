import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Notification } from "@/models/Notification";

const patchNotificationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mark_all_read") }),
  z.object({ action: z.literal("clear_read") }),
  z.object({
    action: z.literal("mark_read"),
    notificationId: z.string().trim().min(1),
  }),
]);

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) return fail("Unauthorized.", 401);

    await connectDB();

    const { searchParams } = new URL(request.url);
    const filter = searchParams.get("filter") === "unread" ? "unread" : "all";
    const rawLimit = Number(searchParams.get("limit") || 30);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(60, Math.max(1, Math.round(rawLimit)))
      : 30;

    const userObjId = new mongoose.Types.ObjectId(session.userId);
    const listQuery: Record<string, unknown> = { recipientUserId: userObjId };
    if (filter === "unread") {
      listQuery.isRead = false;
    }

    const [items, unreadCount] = await Promise.all([
      Notification.find(listQuery).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({
        recipientUserId: userObjId,
        isRead: false,
      }),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: {
          unreadCount,
          notifications: items.map((n) => ({
            id: n._id.toString(),
            category: n.category,
            title: n.title,
            message: n.message,
            href: n.href || "",
            isRead: n.isRead,
            readAt: n.readAt ?? null,
            createdAt: n.createdAt,
          })),
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session) return fail("Unauthorized.", 401);

    await connectDB();

    const body = await request.json();
    const parsed = patchNotificationSchema.parse(body);
    const userObjId = new mongoose.Types.ObjectId(session.userId);

    if (parsed.action === "mark_all_read") {
      const res = await Notification.updateMany(
        { recipientUserId: userObjId, isRead: false },
        { $set: { isRead: true, readAt: new Date() } }
      );
      return ok({
        message: "All notifications marked as read.",
        modifiedCount: res.modifiedCount,
        unreadCount: 0,
      });
    }

    if (parsed.action === "clear_read") {
      const res = await Notification.deleteMany({
        recipientUserId: userObjId,
        isRead: true,
      });
      const unreadCount = await Notification.countDocuments({
        recipientUserId: userObjId,
        isRead: false,
      });
      return ok({
        message: `Cleared ${res.deletedCount} read notification${res.deletedCount === 1 ? "" : "s"}.`,
        deletedCount: res.deletedCount,
        unreadCount,
      });
    }

    // action === "mark_read"
    if (!mongoose.Types.ObjectId.isValid(parsed.notificationId)) {
      return fail("Invalid notification ID.", 400);
    }

    await Notification.updateOne(
      { _id: parsed.notificationId, recipientUserId: userObjId },
      { $set: { isRead: true, readAt: new Date() } }
    );

    const unreadCount = await Notification.countDocuments({
      recipientUserId: userObjId,
      isRead: false,
    });

    return ok({ unreadCount });
  } catch (error) {
    return handleApiError(error);
  }
}
