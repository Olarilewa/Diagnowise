import { SourceTag } from "@/components/ui/badges";
import { DeleteReportButton } from "./delete-report-button";

export interface HistoryItem {
  id: string;
  summary: string;
  created_at: string;
  urgency: string | null;
}

const URGENCY_LABEL: Record<string, string> = {
  emergency: "Emergency care advised",
  urgent: "Be seen within a day",
  soon: "See a clinician in the next few days",
  routine: "Mention at your next appointment",
};

/**
 * Each entry is labelled by where its content came from: the text is what the patient said (Patient-reported) and the
 * urgency line is fixed-wording guidance (System-derived). Possible conditions are deliberately NOT repeated here:
 * they appear only with their disclaimer, when a report is first analysed.
 */
export function ReportHistory({ items }: { items: HistoryItem[] }) {
  if (items.length === 0) return <p className="text-sm text-slate">Nothing here yet.</p>;
  return (
    <ul className="space-y-2">
      {items.map((r) => (
        <li key={r.id} className="rounded-xl border border-border bg-white p-4">
          <div className="mb-1 flex items-center justify-between gap-3 text-xs text-slate">
            <span>{new Date(r.created_at).toLocaleDateString()}</span>
            <SourceTag source="patient" />
          </div>
          <div className="text-sm text-graphite">{r.summary.length > 140 ? `${r.summary.slice(0, 140)}…` : r.summary}</div>
          {r.urgency && URGENCY_LABEL[r.urgency] && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs font-semibold text-teal-deep">{URGENCY_LABEL[r.urgency]}</span>
              <SourceTag source="system" />
            </div>
          )}
          <div className="mt-2">
            <DeleteReportButton id={r.id} />
          </div>
        </li>
      ))}
    </ul>
  );
}
