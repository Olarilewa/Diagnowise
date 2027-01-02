-- Verifies 0010. Run on a clean database after the full chain (00 stub, 0001-0010).
\set ON_ERROR_STOP on
create or replace function public.test_expect_fail(tag text, stmt text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then raise notice 'PASS %: rejected (%)', tag, sqlerrm; return; end;
  raise exception 'FAIL %: statement was allowed: %', tag, stmt;
end $$;
create or replace function public.test_expect_eq(tag text, got bigint, want bigint) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAIL %: got %, wanted %', tag, got, want; end if;
  raise notice 'PASS %: %', tag, got;
end $$;
create or replace function public.test_expect_rows(tag text, stmt text, want bigint) returns void language plpgsql as $$
declare n bigint;
begin
  execute stmt; get diagnostics n = row_count;
  if n <> want then raise exception 'FAIL %: % rows affected, wanted %', tag, n, want; end if;
  raise notice 'PASS %: % rows', tag, n;
end $$;
insert into public.organizations (id, name) values ('00000000-0000-0000-0000-0000000000a1','Hospital A'),('00000000-0000-0000-0000-0000000000a2','Hospital B');
insert into auth.users (id, email, raw_user_meta_data) values
 ('d6000000-0000-0000-0000-000000000001','clin@x.org','{"name":"Dr A"}'),
 ('d6000000-0000-0000-0000-000000000002','adminA@x.org','{"name":"Admin A"}'),
 ('d6000000-0000-0000-0000-000000000003','adminB@x.org','{"name":"Admin B"}'),
 ('d6000000-0000-0000-0000-000000000004','pat@x.org','{"account_type":"patient","name":"A Patient"}');
update public.users set organization_id='00000000-0000-0000-0000-0000000000a1', specialty='IM' where id='d6000000-0000-0000-0000-000000000001';
update public.users set role='hospital_admin', organization_id='00000000-0000-0000-0000-0000000000a1' where id='d6000000-0000-0000-0000-000000000002';
update public.users set role='hospital_admin', organization_id='00000000-0000-0000-0000-0000000000a2' where id='d6000000-0000-0000-0000-000000000003';
do $$ begin if not exists (select 1 from pg_roles where rolname = 'app_user') then create role app_user nologin; end if; end $$;
grant usage on schema public to app_user; grant select,insert,update,delete on all tables in schema public to app_user; grant execute on all functions in schema public to app_user;
grant usage on schema auth to app_user; grant execute on function auth.uid() to app_user;
set role app_user;
select set_config('app.current_user_id','d6000000-0000-0000-0000-000000000001',false) \gset
select public.test_expect_rows('T1 a signed-in user can record an audit event in their own name (the exact statement the app runs)', $q$insert into public.audit_logs (user_id, action, entity, entity_id, metadata) values (auth.uid(), 'case.analyzed', 'case', gen_random_uuid(), '{}')$q$, 1);
select public.test_expect_fail('T2 ...but not in someone else''s name', $q$insert into public.audit_logs (user_id, action, entity) values ('d6000000-0000-0000-0000-000000000002', 'case.analyzed', 'case')$q$);
select public.test_expect_rows('T3 the log is append-only: UPDATE changes nothing', $q$update public.audit_logs set action = 'tampered'$q$, 0);
select public.test_expect_rows('T4 ...and DELETE removes nothing', $q$delete from public.audit_logs$q$, 0);
select public.test_expect_eq('T5 the user can read their own audit events', (select count(*) from public.audit_logs), 1);
select set_config('app.current_user_id','d6000000-0000-0000-0000-000000000002',false) \gset
select public.test_expect_eq('T6 a hospital admin in the same organization can read it', (select count(*) from public.audit_logs), 1);
select set_config('app.current_user_id','d6000000-0000-0000-0000-000000000003',false) \gset
select public.test_expect_eq('T7 a hospital admin in a DIFFERENT organization cannot', (select count(*) from public.audit_logs), 0);
select set_config('app.current_user_id','d6000000-0000-0000-0000-000000000004',false) \gset
select public.test_expect_rows('T8 a patient can record their own audit event too', $q$insert into public.audit_logs (user_id, action, entity, metadata) values (auth.uid(), 'patient.report_submitted', 'patient_report', '{"urgency":"soon"}')$q$, 1);
select public.test_expect_eq('T9 ...and cannot read the clinician''s events', (select count(*) from public.audit_logs where action = 'case.analyzed'), 0);
select set_config('app.current_user_id','',false) \gset
select public.test_expect_fail('T10 an anonymous caller cannot write audit events', $q$insert into public.audit_logs (user_id, action, entity) values ('d6000000-0000-0000-0000-000000000001', 'x', 'y')$q$);
reset role;
