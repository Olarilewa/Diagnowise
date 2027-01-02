import { test } from "node:test";
import assert from "node:assert/strict";
import { createFakeSupabase } from "./fake-supabase";
import { deletePatientReport, exportPatientData } from "../lib/patient/data-controls";
import { recordAuditEvent } from "../lib/security/auth";
import { ForbiddenError, NotFoundError, ValidationError } from "../lib/utilities/errors";

const R1 = "11111111-1111-4111-8111-111111111111";
const R2 = "22222222-2222-4222-8222-222222222222";
const P1 = { id: "pat-1", email: "p1@x.org" };
const USERS = [
  { id: "pat-1", role: "patient", name: "Pat One", email: "p1@x.org" },
  { id: "pat-2", role: "patient", name: "Pat Two", email: "p2@x.org" },
  { id: "cl-1", role: "clinician", name: "Dr C", email: "c@x.org" },
];
const reports = () => [
  { id: R1, patient_id: "pat-1", summary: "my stomach hurts", onset: null, severity: null, details: { urgency: "soon", possible_conditions: ["Gastritis"] }, created_at: "2026-12-01T10:00:00Z" },
  { id: R2, patient_id: "pat-2", summary: "someone else's private report", onset: null, severity: null, details: { urgency: "routine" }, created_at: "2026-12-02T10:00:00Z" },
];
const make = (user = P1) =>
  Object.assign(createFakeSupabase({ authUser: user, tables: { users: [...USERS], patient_reports: reports(), audit_logs: [] } }), {
    rpc: async () => ({ data: [{ consent_id: "c1", clinician_name: "Dr C", granted_at: "2026-12-03T00:00:00Z", revoked_at: null }], error: null }),
  });

test("delete: removes the patient's own report, leaves others alone, and audits the action without content", async () => {
  const sb = make();
  await deletePatientReport(sb, { reportId: R1 });
  const { data: left } = await sb.from("patient_reports");
  assert.deepEqual(left.map((r: any) => r.id), [R2]);
  const { data: audit } = await sb.from("audit_logs");
  assert.equal(audit.length, 1);
  assert.equal(audit[0].action, "patient.report_deleted");
  assert.equal(audit[0].entity_id, R1);
  assert.deepEqual(audit[0].metadata, {});
});

test("delete: a patient cannot delete someone else's report (and learns nothing about it)", async () => {
  const sb = make();
  await assert.rejects(() => deletePatientReport(sb, { reportId: R2 }), NotFoundError);
  const { data } = await sb.from("patient_reports");
  assert.equal(data.length, 2, "the other patient's row is intact");
});

test("delete: rejects malformed ids, missing reports, and non-patients", async () => {
  await assert.rejects(() => deletePatientReport(make(), { reportId: "not-a-uuid" }), ValidationError);
  await assert.rejects(() => deletePatientReport(make(), { reportId: "33333333-3333-4333-8333-333333333333" }), NotFoundError);
  await assert.rejects(() => deletePatientReport(make({ id: "cl-1", email: "c@x.org" }), { reportId: R1 }), ForbiddenError);
});

test("export: contains only this patient's own data, plus account and sharing, and audits counts only", async () => {
  const sb = make();
  const out = await exportPatientData(sb);
  assert.equal(out.format, "diagnowise-patient-export/1");
  assert.deepEqual(out.account, { name: "Pat One", email: "p1@x.org" });
  assert.deepEqual(out.reports.map((r) => r.id), [R1]);
  assert.ok(!JSON.stringify(out).includes("someone else's private report"));
  assert.equal(out.sharing.length, 1);
  const { data: audit } = await sb.from("audit_logs");
  assert.equal(audit[0].action, "patient.data_exported");
  assert.deepEqual(audit[0].metadata, { reports: 1 });
});

test("export: refuses non-patients", async () => {
  await assert.rejects(() => exportPatientData(make({ id: "cl-1", email: "c@x.org" })), ForbiddenError);
});

test("audit helper: a failed write does not block the user but is loud, stable, and free of case details", async () => {
  const lines: string[] = [];
  const original = console.error;
  console.error = (...a: unknown[]) => lines.push(a.map(String).join(" "));
  try {
    const failing = { from: () => ({ insert: async () => ({ error: { code: "42501", message: "new row violates row-level security policy" } }) }) } as any;
    await recordAuditEvent(failing, { userId: "u", action: "case.analyzed", entity: "case", entityId: "e", metadata: { secret: "patient has a rare condition" } });
  } finally {
    console.error = original;
  }
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /^AUDIT_WRITE_FAILED action=case\.analyzed entity=case code=42501$/);
  assert.ok(!lines[0]!.includes("rare condition"));
});
