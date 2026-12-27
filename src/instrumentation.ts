declare global {
  var daymarkReminderTimer: ReturnType<typeof setInterval> | undefined;
}

export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.ENABLE_LOCAL_CRON === "false" ||
    !process.env.MONGODB_URI
  ) {
    return;
  }

  if (globalThis.daymarkReminderTimer) return;

  const { processDueReminders } = await import("@/lib/reminderService");

  globalThis.daymarkReminderTimer = setInterval(async () => {
    try {
      const result = await processDueReminders();
      if (
        result.emailsSent > 0 ||
        result.pushesSent > 0 ||
        result.errors.length > 0
      ) {
        console.log("[Daymark Reminders]", result);
      }
    } catch (err) {
      console.error("[Daymark Reminders Error]", err);
    }
  }, 60_000);
}
