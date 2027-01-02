/**
 * Diagnowise web — patient data controls: delete a report, export everything.
 *
 * These exist because a patient must be able to see, take and remove their own information.
 * Deleting a report also removes it for any clinician it was shared with (sharing is a view of the same row).
 * Audit events record the action and the report id, never the report's content.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/types/database";
import { recordAuditEvent, requirePatient } from "@/lib/security/auth";
import { validateBody } from "@/lib/validation/schemas";
import { NotFoundError } from "@/lib/utilities/errors";
import { listMyConsents } from "@/lib/patient/consent";

const deleteSchema = z.object({ reportId: z.string().uuid() });

export async function deletePatientReport(supabase: SupabaseClient<Database>, rawInput: unknown): Promise<void> {
  const user = await requirePatient(supabase);
  const { reportId } = validateBody(deleteSchema, rawInput);
  // Scoped by patient_id as well as by RLS: the query can only ever touch this patient's own row.
  const { data, error } = await supabase.from("patient_reports").delete().eq("id", reportId).eq("patient_id", user.id).select("id");
  if (error) throw new Error("Could not delete the report.");
  if (!data || data.length === 0) throw new NotFoundError("Report");
  await recordAuditEvent(supabase, { userId: user.id, action: "patient.report_deleted", entity: "patient_report", entityId: reportId, metadata: {} });
}

export interface PatientDataExport {
  format: "diagnowise-patient-export/1";
  exportedAt: string;
  account: { name: string; email: string };
  reports: { id: string; summary: string; onset: string | null; severity: string | null; details: unknown; created_at: string }[];
  sharing: unknown[];
}

export async function exportPatientData(supabase: SupabaseClient<Database>): Promise<PatientDataExport> {
  const user = await requirePatient(supabase);
  const { data, error } = await supabase.from("patient_reports").select("id, summary, onset, severity, details, created_at").eq("patient_id", user.id).order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error("Could not read your reports.");
  const sharing = await listMyConsents(supabase);
  await recordAuditEvent(supabase, { userId: user.id, action: "patient.data_exported", entity: "patient", entityId: user.id, metadata: { reports: (data ?? []).length } });
  return {
    format: "diagnowise-patient-export/1",
    exportedAt: new Date().toISOString(),
    account: { name: user.profile.name, email: user.email },
    reports: (data ?? []) as PatientDataExport["reports"],
    sharing,
  };
}
