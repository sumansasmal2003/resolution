import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Notification } from "@/models/Notification";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ notificationId: string }> }
) {
  try {
    const session = await getSession();
    if (!session) return fail("Unauthorized.", 401);

    const { notificationId } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(notificationId)) {
      return fail("Invalid notification ID.", 400);
    }

    await connectDB();
    const userObjId = new mongoose.Types.ObjectId(session.userId);

    const deleted = await Notification.findOneAndDelete({
      _id: notificationId,
      recipientUserId: userObjId,
    }).lean();

    if (!deleted) {
      return fail("Notification not found.", 404);
    }

    const unreadCount = await Notification.countDocuments({
      recipientUserId: userObjId,
      isRead: false,
    });

    return ok({ unreadCount });
  } catch (error) {
    return handleApiError(error);
  }
}
