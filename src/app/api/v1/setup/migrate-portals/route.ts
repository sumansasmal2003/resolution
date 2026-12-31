import { connectDB } from "@/lib/db";
import { getPortalForRole, normalizePhone } from "@/lib/portal";
import { ok, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

export async function POST() {
  try {
    await connectDB();

    // 1. Backfill `portal` and normalized `phone` on all existing user records
    const users = await User.find().select("_id role portal phone");
    let updatedCount = 0;

    for (const user of users) {
      const expectedPortal = getPortalForRole(user.role);
      const expectedPhone = normalizePhone(user.phone);
      let dirty = false;

      if (user.portal !== expectedPortal) {
        user.portal = expectedPortal;
        dirty = true;
      }
      if ((user.phone || "") !== expectedPhone) {
        user.phone = expectedPhone;
        dirty = true;
      }

      if (dirty) {
        await User.updateOne(
          { _id: user._id },
          { $set: { portal: expectedPortal, phone: expectedPhone } }
        );
        updatedCount++;
      }
    }

    // 2. Drop legacy global unique email index if present
    let droppedLegacyEmailIndex = false;
    const indexes = await User.collection.indexes();
    const legacyEmailIdx = indexes.find(
      (idx) =>
        idx.name === "email_1" &&
        idx.unique === true &&
        Object.keys(idx.key ?? {}).length === 1
    );

    if (legacyEmailIdx) {
      await User.collection.dropIndex("email_1");
      droppedLegacyEmailIndex = true;
    }

    // 3. Sync new compound unique indexes ({ email, portal } & { phone, portal })
    await User.syncIndexes();

    return ok({
      message: "Portal uniqueness migration completed successfully.",
      usersBackfilled: updatedCount,
      droppedLegacyEmailIndex,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
