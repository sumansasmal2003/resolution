import { Suspense } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from "lucide-react";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function getParam(
  params: Record<string, string | string[] | undefined>,
  key: string
): string {
  const val = params[key];
  return Array.isArray(val) ? val[0] ?? "" : val ?? "";
}

async function EmailActionContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const status = getParam(params, "status");
  const title = getParam(params, "title");
  const date = getParam(params, "date");
  const minutes = getParam(params, "minutes") || "120";

  let icon = <CheckCircle2 className="h-7 w-7 text-emerald-600" />;
  let iconBg = "bg-emerald-50 border-emerald-200";
  let heading = "Day Marked Complete";
  let description = `Great job! "${title}" has been logged for ${date}. Email reminders are paused until tomorrow.`;

  if (status === "fallback") {
    icon = <ShieldCheck className="h-7 w-7 text-emerald-600" />;
    heading = "Fallback Logged — Streak Saved";
    description = `You kept momentum alive on "${title}" for ${date}. Showing up on low-energy days is what builds lasting habits.`;
  } else if (status === "already_checked_in") {
    icon = <CheckCircle2 className="h-7 w-7 text-slate-700" />;
    iconBg = "bg-slate-100 border-slate-200";
    heading = "Already Checked In";
    description = `"${title}" was already marked complete for ${date}. No more reminders will be sent today.`;
  } else if (status === "snoozed") {
    icon = <Clock className="h-7 w-7 text-indigo-600" />;
    iconBg = "bg-indigo-50 border-indigo-200";
    heading = `Reminders Snoozed (${minutes} mins)`;
    description = `We've paused emails for "${title}" for the next ${minutes} minutes so you can focus undisturbed.`;
  } else if (
    status === "expired" ||
    status === "invalid" ||
    status === "not_found" ||
    status === "error"
  ) {
    icon = <AlertCircle className="h-7 w-7 text-rose-600" />;
    iconBg = "bg-rose-50 border-rose-200";
    heading = status === "expired" ? "Link Expired" : "Action Could Not Complete";
    description =
      status === "expired"
        ? "This one-click email link has expired. Open your dashboard to check in directly."
        : "This resolution link is invalid or the resolution was deleted.";
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <div
        className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${iconBg}`}
      >
        {icon}
      </div>

      <h1 className="mt-5 text-xl font-bold tracking-tight text-slate-900">
        {heading}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {description}
      </p>

      <Link
        href="/"
        className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Daymark Dashboard
      </Link>
    </div>
  );
}

export default function EmailActionPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Suspense
        fallback={
          <div className="h-64 w-full max-w-md animate-pulse rounded-2xl border border-slate-200 bg-white p-8 shadow-sm" />
        }
      >
        <EmailActionContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
