import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Booking } from "@/models/Booking";
import { Business } from "@/models/Business";
import { BookingMessage } from "@/models/BookingMessage";

const messageSchema = z.object({
  text: z.string().trim().min(1, "Message cannot be empty").max(1000),
});

async function authorizeParticipant(bookingId: string, userId: string, role: string) {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    return { allowed: false as const, status: 400, message: "Invalid booking ID." };
  }

  const booking = await Booking.findById(bookingId)
    .select("customerId businessId technicianUserId status")
    .lean();

  if (!booking) {
    return { allowed: false as const, status: 404, message: "Booking not found." };
  }

  if (booking.customerId.toString() === userId) {
    return { allowed: true as const, booking };
  }

  if (booking.technicianUserId?.toString() === userId) {
    return { allowed: true as const, booking };
  }

  if (role === "business_owner") {
    const owned = await Business.exists({
      _id: booking.businessId,
      ownerId: userId,
    });
    if (owned) return { allowed: true as const, booking };
  }

  if (role === "super_admin" || role === "admin") {
    return { allowed: true as const, booking };
  }

  return {
    allowed: false as const,
    status: 403,
    message: "You are not a participant in this booking.",
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ bookingId: string }> }
) {
  try {
    const session = await getSession();
    if (!session) return fail("Authentication required.", 401);

    await connectDB();

    const { bookingId } = await context.params;
    const access = await authorizeParticipant(
      bookingId,
      session.userId,
      session.role
    );
    if (!access.allowed) return fail(access.message, access.status);

    const messages = await BookingMessage.find({ bookingId })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();

    return ok({
      currentUserId: session.userId,
      isReadOnly:
        access.booking.status === "completed" ||
        access.booking.status === "cancelled",
      messages: messages.map((m) => ({
        id: m._id.toString(),
        senderId: m.senderId.toString(),
        senderName: m.senderName,
        senderRole: m.senderRole,
        text: m.text,
        createdAt: m.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ bookingId: string }> }
) {
  try {
    const session = await getSession();
    if (!session) return fail("Authentication required.", 401);

    await connectDB();

    const { bookingId } = await context.params;
    const access = await authorizeParticipant(
      bookingId,
      session.userId,
      session.role
    );
    if (!access.allowed) return fail(access.message, access.status);

    if (
      access.booking.status === "completed" ||
      access.booking.status === "cancelled"
    ) {
      return fail("This conversation is archived because the booking is closed.", 400);
    }

    const body = await request.json();
    const { text } = messageSchema.parse(body);

    const created = await BookingMessage.create({
      bookingId,
      senderId: session.userId,
      senderName: session.name,
      senderRole: session.role,
      text,
    });

    return ok(
      {
        message: {
          id: created._id.toString(),
          senderId: created.senderId.toString(),
          senderName: created.senderName,
          senderRole: created.senderRole,
          text: created.text,
          createdAt: created.createdAt,
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
