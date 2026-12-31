import { clearSessionCookie } from "@/lib/auth";
import { ok, handleApiError } from "@/lib/api-response";

export async function POST() {
  try {
    await clearSessionCookie();
    return ok({ message: "Logged out successfully." });
  } catch (error) {
    return handleApiError(error);
  }
}
