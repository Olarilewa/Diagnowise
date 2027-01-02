-- =============================================================================
-- Diagnowise — 0010_audit_log_insert.sql  (V2 Phase 1: foundation repair, finding F2)
--
-- audit_logs had a SELECT policy and NO INSERT policy, but the application writes audit
-- events from the signed-in user's own session (web/lib/security/auth.ts recordAuditEvent).
-- Under real row-level security every such write was rejected, and because the helper logs
-- and carries on, nothing noticed. (Reproduced on the migration chain: "new row violates
-- row-level security policy for table audit_logs".)
--
-- Fix: a user may append an audit row ONLY in their own name. There is still no UPDATE or
-- DELETE policy, so the log stays append-only for every client.
-- =============================================================================
create policy "users append audit events in their own name" on public.audit_logs for insert
  with check (user_id = auth.uid());
