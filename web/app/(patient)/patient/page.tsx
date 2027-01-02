import Link from "next/link";
import { Download } from "lucide-react";
import { getRouteHandlerSupabaseClient } from "@/lib/database/server-client";
import { requirePatient } from "@/lib/security/auth";
import { ReportForm } from "./report-form";
import { ReportHistory, type HistoryItem } from "./report-history";

export default async function PatientHomePage() {
  const supabase = getRouteHandlerSupabaseClient();
  const user = await requirePatient(supabase);
  const { data: reports } = await supabase.from("patient_reports").select("id, summary, details, created_at").order("created_at", { ascending: false }).limit(10);
  const items: HistoryItem[] = (reports ?? []).map((r) => ({
    id: r.id,
    summary: r.summary,
    created_at: r.created_at,
    urgency: typeof r.details?.urgency === "string" ? r.details.urgency : null,
  }));

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="font-display text-2xl font-bold">Hello, {user.profile.name.split(" ")[0]}</h1>
      <p className="mb-8 mt-1 text-sm text-slate">
        Describe what you&apos;re experiencing and we&apos;ll help you understand when to seek care. This is not a diagnosis, and it never replaces a clinician.
      </p>

      <ReportForm />

      <h2 className="mb-3 mt-12 font-display text-sm font-semibold">Your earlier reports</h2>
      <ReportHistory items={items} />

      <section aria-labelledby="data-heading" className="mt-12 rounded-2xl border border-border bg-white p-5">
        <h2 id="data-heading" className="font-display text-sm font-semibold">
          Your information
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate">
          Your reports are private to you. A clinician can see one only if you choose to share it. You can take a copy of everything Diagnowise holds about you, or delete a report, at any time.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm font-semibold">
          <a href="/patient/export" download className="inline-flex items-center gap-2 text-teal-deep underline underline-offset-4">
            <Download size={16} aria-hidden="true" /> Download my data
          </a>
          <Link href="/patient/sharing" className="text-teal-deep underline underline-offset-4">
            Manage who can see my reports
          </Link>
        </div>
      </section>
    </main>
  );
}
