"use server";

import { getRouteHandlerSupabaseClient } from "@/lib/database/server-client";
import { deletePatientReport } from "@/lib/patient/data-controls";
import { ForbiddenError, NotFoundError, UnauthenticatedError, ValidationError } from "@/lib/utilities/errors";

export type DeleteReportResult = { ok: true } | { ok: false; error: string };

export async function deleteReport(reportId: string): Promise<DeleteReportResult> {
  try {
    await deletePatientReport(getRouteHandlerSupabaseClient(), { reportId });
    return { ok: true };
  } catch (err) {
    if (err instanceof NotFoundError) return { ok: false, error: "That report no longer exists." };
    if (err instanceof ValidationError) return { ok: false, error: "That report could not be found." };
    if (err instanceof UnauthenticatedError || err instanceof ForbiddenError) return { ok: false, error: "Please sign in with your patient account." };
    console.error("deleteReport failed", err instanceof Error ? err.message : err);
    return { ok: false, error: "We couldn't delete that just now. Please try again." };
  }
}
