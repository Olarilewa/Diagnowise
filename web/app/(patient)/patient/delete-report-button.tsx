"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteReport } from "@/app/actions/patient-data";

/** Two-step delete: the first click only asks; deleting also removes the report for any clinician it was shared with. */
export function DeleteReportButton({ id }: { id: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    const res = await deleteReport(id);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="text-xs font-semibold text-slate underline underline-offset-2 hover:text-graphite">
        Delete<span className="sr-only"> this report</span>
      </button>
    );
  }
  return (
    <div className="mt-2 rounded-lg border border-border bg-porcelain p-3 text-xs text-graphite">
      <p>Delete this report? It will also be removed for any clinician you shared it with. This cannot be undone.</p>
      <div className="mt-2 flex gap-3">
        <button type="button" onClick={confirm} disabled={busy} className="font-semibold text-danger underline underline-offset-2 disabled:opacity-50">
          {busy ? "Deleting…" : "Yes, delete it"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="font-semibold text-slate underline underline-offset-2">
          Keep it
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
