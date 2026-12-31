import { z } from "zod";
import { requireTechnician } from "@/lib/technician-guard";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(72),
});

export async function PATCH(request: Request) {
  try {
    const guard = await requireTechnician();
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const { currentPassword, newPassword } = passwordSchema.parse(body);

    const user = await User.findById(guard.actor.userId).select("+passwordHash");
    if (!user) {
      return fail("Account not found.", 404);
    }

    const matches = await verifyPassword(currentPassword, user.passwordHash);
    if (!matches) {
      return fail("Current password is incorrect.", 400);
    }

    user.passwordHash = await hashPassword(newPassword);
    user.mustChangePassword = false;
    await user.save();

    return ok({ message: "Password updated successfully." });
  } catch (error) {
    return handleApiError(error);
  }
}
