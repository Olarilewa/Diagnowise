# Diagnowise V2: Current-State Audit (Phase Zero)

**Audited:** `main` at commit `0411c21` ("fix: website homepage copy and ui", 2026-11-06). **Audit run:** December 2026.
**Method:** read the code, ran the tests, queried a real Postgres built from the migrations, searched the whole source tree, and
reviewed the external projects and licences named in the V2 directive. **No code was changed.** Every statement below is backed by
something found in the repository or a command that was run; where something could not be verified, it says so.

Classification scale (from the directive): **IV** implemented and verified, **II** implemented but needs improvement,
**PI** partially implemented, **DN** designed but not implemented, **ND** not yet designed.

## 0. The four findings that matter most
1. **There is no multimodal code in the repository.** The directive asks for an audit of "the multimodal capabilities already implemented in
   core/". There are none. A search of all source for image, vision, base64, media types, DICOM, upload, storage and OCR returned no matches.
   The model contract is text-only. Multimodal AI and medical imaging are therefore **new builds**, not extensions. (Section 3.)
2. **Contradiction detection never runs for real cases.** The orchestrator runs that stage only if `workingDiagnosis` is set. Application code
   *reads* `cases.working_diagnosis` but nothing ever *writes* it, and no UI exists to set it. The stage works through the stateless
   `/api/clinical/contradictions` endpoint (caller supplies a diagnosis) but is unreachable from the case workspace. (Section 9, F1.)
3. **Audit logging fails silently under real row-level security.** `audit_logs` has a SELECT policy and no INSERT policy; the app writes audit
   events from the user's own session. Tested on the real migration chain: the insert is rejected ("new row violates row-level security policy")
   and the helper logs the error instead of failing. Earlier project documents say audit events are recorded; in production they were not. (F2.)
4. **There is no clinician confirmation workflow**, and re-running an analysis *appends* a second full set of diagnoses and red flags rather
   than superseding the first. Both block the "AI proposes, clinician decides" loop the directive requires. (F3, F4.)

## 1. Existing architecture
npm workspace with two packages plus Supabase SQL: `core/` (`@diagnowise/core`, no database dependency) and `web/` (Next.js 14.2.35, App Router,
Tailwind, Supabase via `@supabase/ssr`). Deployed by the owner on Vercel (not verifiable from the repository). `integrations/`, `knowledge/` and
`evaluation/` contain only placeholder READMEs. Data flow: browser, Next.js route handler or server action, `web/lib/*` handler, `@diagnowise/core`
orchestrator, a `ModelProvider` adapter, then back; persistence through the caller's own RLS-scoped Supabase session.

## 2. Existing features
| Area | What exists | Class |
|---|---|---|
| Auth and onboarding | Supabase email/password, confirmation callback, role-first sign-up (patient, clinician, hospital), onboarding via `create_organization()` | IV |
| Case workflow | Create patient and case, run analysis, workspace with differential, red flags, contradiction panel, investigations, follow-up, timeline | II (F1, F4) |
| Reasoning pipeline | Normalize, red flags, differential, contradictions, missing information, investigations, follow-up; optional safety verification; patient explanation | II |
| Provider layer | Anthropic, OpenAI-compatible (also local models), Google, failover, env-driven per-stage routing | II (text only) |
| Patient area | Symptom report, fixed-copy urgency guidance, emergency and crisis screen, AI explanation with possible diagnoses behind a kill switch, consent sharing by clinician code | II (gated; no real-model validation) |
| Hospital area | Database layer for safety signals and review workflow (migration 0008); web has only a facility home page | PI |
| Facility ranking | Pure function with property tests; **no facility data, no screens** | PI |
| Public API | 7 session-authenticated `/api/clinical/*` endpoints | PI |
| Homepage and sign-up | Rebuilt, accessibility-audited | IV |

## 3. Existing multimodal capabilities: none
- **Contract.** `CompletionRequest` is `{ systemPrompt, userPrompt, maxTokens }` and `CompletionResult` is `{ text, model, usage }`. There is no field for an
  image, document or attachment, in any adapter.
- **Search.** `image_url|inlineData|base64|media_type|multimodal|vision|dicom|vlm|ocr|createSignedUrl|storage.from|FileReader|type="file"` across
  `core/src`, `web/lib`, `web/app`, `web/components`, `web/types` and `supabase/migrations`: zero matches.
- **Schema.** No storage bucket, no media table, no file column.
- **UI.** No file input anywhere. A patient photo upload was discussed with the owner but never built.
- **Implication.** Image analysis today could only be bolted on through a prompt, which the directive rejects. The model contract, the data model and storage
  must be extended first (Roadmap phase 4). Nothing existing needs to be replaced, so the "do not replace existing multimodal" rule is trivially satisfied.

## 4. AI providers and routing
`core/src/providers/`: `anthropic.ts` (raw fetch, default model constant in the adapter), `openai.ts` (Chat Completions; also covers local servers via `baseUrl`),
`google.ts` (Gemini generateContent), `failover.ts`, `mock.ts`. `provider-registry.ts` builds a stage-to-provider map from `AI_PROVIDER_*` variables.
Failover happens only on availability errors (5xx, 429, 408, network), never on 400/401/403/404.
**Gaps:** no capability metadata (modalities, context limit, structured-output support, tool use), no routing by task, cost, latency or reliability, no
"required modality" check, so a future image task could be sent to a text-only model unless the registry is extended. The OpenAI and Google adapters have
only been tested against mocked HTTP. The Anthropic adapter has one live test (a deliberate 401). No real model output has ever been observed in testing.

## 5. Database and API
Nine migrations; 18 public tables, all with RLS enabled. Two have **zero policies by design** (`clinician_share_codes`, `consent_code_attempts`, reachable only
through SECURITY DEFINER functions). Every SECURITY DEFINER function pins `search_path`. Verified by catalog query on the real chain.
Endpoints: `POST /api/clinical/{analyze, explain, differential, red-flags, missing-information, contradictions, follow-up}`, all session-authenticated, none
versioned, none rate limited, no OpenAPI description. Server actions: auth, cases, patient, consent. **No API keys, no `api_keys` table.**
**Policy gaps found:** `audit_logs` (no INSERT, F2); `diagnoses` has SELECT and INSERT only, so no clinician can update a diagnosis (blocks confirmation, F3).

## 6. Frontend
Real: `/`, `/sign-in`, `/sign-up` (+ patient, clinician, hospital), `/onboarding`, `/dashboard`, `/cases/new`, `/cases/[id]`, `/patient`, `/patient/sharing`,
`/patient-reports`, `/hospital`. Thin or missing: hospital dashboard, departments, reviews, signals; Atlas; evidence views; imaging workspace; developer portal; API-key
management; knowledge contribution. (Full route list in the appendix.)

## 7. Clinical safety mechanisms that exist
Over-certainty phrase guardrail on every stage output; AI proposes, clinician review labelling in the UI; optional second-model safety verification (off by
default); patient emergency and crisis screen with no model involved; fixed-copy patient guidance with monotonic urgency and a fail-safe when the AI is down;
the patient explanation stage (conditions limited to the pipeline's own differential, banner and disclaimer set by code, whole-output rejection on reassurance,
ruling-out, treatment, statistics or certainty, one retry, then nothing shown); kill switch `PATIENT_DIAGNOSES_ENABLED=false`; sharing gated by patient consent.
**Limits:** the pattern rules are a partial net, not a proof; nothing has been evaluated against a real model or reviewed by a clinician.

## 8. Test coverage (executed in this audit)
`npm ci` ok; typecheck: 0 errors. **Core 112 of 112 and web 53 of 53 tests pass.** SQL suites on the real chain: 02 patient layer 39, 03 consent 31, 04 hospital 56,
05 organization creation 25 assertions pass; suite 01 exits cleanly but prints results instead of asserting them. **Not covered:** any live model, browser end-to-end
flows with real data, the OpenAI and Google adapters against real APIs, load, security scanning. **No CI exists** (`.github/` is absent), so nothing runs automatically.

## 9. Findings: defects, security, debt
| ID | Finding | Evidence | Severity |
|---|---|---|---|
| F1 | Contradiction detection unreachable from the app | `grep`: no writer of `working_diagnosis`; `orchestrator.ts:215` gates the stage | High |
| F2 | Audit writes rejected by RLS, failure swallowed | Real-chain insert test; `auth.ts` helper logs and continues | High |
| F3 | No clinician confirmation; no UPDATE policy on `diagnoses`; no confirmed or ruled-out state | Policy catalog; code search | High |
| F4 | Re-analysis duplicates results; no supersede or history | `persist-analysis.ts` contains only inserts | Medium (code inspection, not exercised end to end) |
| F5 | Dependency advisories: `npm audit --omit=dev` reports 7 (1 critical, 4 high, 2 low) incl. `next@14.2.35` (fix needs 15.5.x or 16.x) and `zod` (fix is a major version) | npm audit output | High; applicability per advisory not yet triaged |
| F6 | No rate limiting or cost controls: every analysis and patient report triggers several paid model calls | Code search | High once the patient area opens |
| F7 | No CI, no CONTRIBUTING, SECURITY, CODE_OF_CONDUCT or issue templates; only LICENSE | Directory listing | Medium |
| F8 | No security headers or CSP configured in code | Code search | Medium |
| F9 | Patient free text goes to a third-party model with an in-app acknowledgement only: no de-identification step, no data-processing agreements | Code review | High before patients are real |
| F10 | Stateless analyses (patient flow, stateless endpoints) are not audit-logged | `NullLogger` by design | Medium |
| F11 | No retention, export or deletion workflow for patient data | Schema review | High before launch (privacy law) |
| F12 | Earlier project documents overstate audit logging (see F2) | Docs | Low, fixed by correcting docs |
| F13 | Sign-up gate for patients is UI-level only | Documented | Low |
No hard-coded secrets were found by a pattern scan of the tree.

**Status after the patient-portal readiness slice of phase 1:** F2 fixed (migration 0010, SQL suite 06, mutation-checked). F6 closed for the patient report path only (hourly and daily caps); the clinician endpoints are still uncapped.
F7 partly: CI and a SQL test runner are added but have not yet run on GitHub; governance files are still missing. F8 partly: baseline headers added, CSP in report-only mode. F11 partly: patients can delete a report and export their data; account deletion and retention are not built.
F1, F3, F4, F5 and F9 are unchanged.

## 10. Architecture gaps against the five engines
| Engine | Today | Gap |
|---|---|---|
| 1 Clinical reasoning | Seven stages plus extras, text only | diagnosis state model and confirmation, versioned reassessment, F1 to F4, bias detection beyond contradictions, capability-aware routing |
| 2 Imaging | None | Everything: contract, storage, DICOM handling, inference service, models, evaluation, workspace |
| 3 Evidence | None | Retrieval, verified citations, evidence classification, licence register |
| 4 Knowledge graph and Atlas | Placeholder directory; merge-guide design only | Schema, provenance workflow, query layer, Atlas pages, contribution workflow |
| 5 Workflow | Facility sign-up, DB layer for signals | Hospital screens, department and membership model, FHIR, SMART, CDS Hooks, Epic |

## 11. Recommended sequence
Repair the foundation first (F1 to F7), then the reasoning state model, then the evaluation harness (so any model can be judged), then multimodal contract
and imaging, with knowledge and evidence alongside, then workflow, then ecosystem and hardening. Detail and dependencies: `V2_IMPLEMENTATION_ROADMAP.md`.

## Appendix: raw output from this audit
### A. Test, typecheck and dependency audit
```
npm ci exit: 0
typecheck errors: 0
--- npm test ---
# tests 112 # pass 112 # fail 0 # skipped 0 # tests 53 # pass 53 # fail 0 # skipped 0 
--- npm audit (production deps) ---
vulnerabilities: {'info': 0, 'low': 2, 'moderate': 0, 'high': 4, 'critical': 1, 'total': 7}
  @supabase/auth-js low | transitive | fix: @supabase/supabase-js@2.121.0
  @supabase/supabase-js low | direct | fix: @supabase/supabase-js@2.121.0
  next critical | direct | fix: next@16.5.3
  postcss high | transitive | fix: next@16.5.3
  source-map-js high | transitive | fix: True
  ws high | transitive | fix: True
  zod high | direct | fix: zod@4.6.7
```
### B. Repository inventory (size, files, routes, environment, dependencies)
```
=== HEAD ===
0411c21 2026-11-06 Olarilewa fix: website homepage copy and ui
53f0663 2026-10-29 Olarilewa chore: diagnowise V2
37035c8 2026-09-07 Olarilewa fix: build core and web worskpaces
dfcab97 2026-09-06 Olarilewa Merge branch 'main' of https://github.com/Olarilewa/Diagnowise

=== size by area (files, lines) ===
core/src: 28 files, 2415 lines
core/test: 9 files, 1226 lines
web/app: 48 files, 2770 lines
web/components: 23 files, 1158 lines
web/lib: 19 files, 1494 lines
web/test: 6 files, 780 lines
supabase/migrations: 9 files, 1226 lines
supabase/tests: 11 files, 869 lines
docs: 8 files, 1124 lines
integrations: 1 files, 55 lines
knowledge: 1 files, 10 lines
evaluation: 1 files, 11 lines

=== placeholder dirs ===
integrations: integrations/README.md 
knowledge: knowledge/README.md 
evaluation: evaluation/README.md 

=== core/src files ===
core/src/facilities/geo.ts
core/src/facilities/recommend.ts
core/src/facilities/types.ts
core/src/index.ts
core/src/json-utils.ts
core/src/logger.ts
core/src/orchestrator.ts
core/src/patient-safety/emergency-screen.ts
core/src/patient-safety/explanation.ts
core/src/patient-safety/guidance.ts
core/src/provider-registry.ts
core/src/provider.ts
core/src/providers/anthropic.ts
core/src/providers/failover.ts
core/src/providers/google.ts
core/src/providers/mock.ts
core/src/providers/openai.ts
core/src/safety/guardrails.ts
core/src/safety/safety-verification-stage.ts
core/src/stages/contradictions.ts
core/src/stages/differential.ts
core/src/stages/extract-and-normalize.ts
core/src/stages/follow-up.ts
core/src/stages/investigations.ts
core/src/stages/missing-information.ts
core/src/stages/patient-explanation.ts
core/src/stages/red-flags.ts
core/src/types.ts

=== ModelProvider contract (core/src/provider.ts, interfaces only) ===
11:export interface CompletionRequest {
12:  systemPrompt: string;
13:  userPrompt: string;
14:  maxTokens?: number;
17:export interface CompletionResult {
18:  text: string;
19:  model: string;
20:  usage?: { inputTokens: number; outputTokens: number };
23:export class ProviderError extends Error {
42:export interface ModelProvider {

=== multimodal search across all source (image/vision/base64/dicom/upload/storage/ocr) ===
(end multimodal grep)

=== API routes ===
web/app/api/clinical/analyze/route.ts
web/app/api/clinical/contradictions/route.ts
web/app/api/clinical/differential/route.ts
web/app/api/clinical/explain/route.ts
web/app/api/clinical/follow-up/route.ts
web/app/api/clinical/missing-information/route.ts
web/app/api/clinical/red-flags/route.ts

=== server actions ===
auth.ts
cases.ts
consent.ts
patient.ts

=== pages ===
/ /(auth)/check-email /(auth)/forgot-password /(auth)/sign-in /(auth)/sign-up /(auth)/sign-up/clinician /(auth)/sign-up/hospital /(auth)/sign-up/patient /(clinician)/cases/[id] /(clinician)/cases/new /(clinician)/dashboard /(clinician)/patient-reports /(hospital)/hospital /(patient)/patient /(patient)/patient/sharing /onboarding 

=== env vars (.env.example) ===
# Copy to .env.local and fill in from your Supabase project settings
# (Project Settings -> API). Never commit the real values.
# Safe to expose to the browser — this is what @supabase/ssr's browser
# client and every RLS-respecting server query authenticate with.
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
# SERVER-ONLY. Bypasses Row-Level Security entirely. Never prefix this with
# NEXT_PUBLIC_, never send it to the browser, never log it. Used only by
# lib/database/client.ts's createServiceRoleClient(), which is itself
# reserved for the handful of genuinely trusted server-only operations
# described in that file's docstring.
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
# SERVER-ONLY. Used by lib/ai/orchestrator.ts's createOrchestrator() to
# build the AnthropicProvider. Get one at https://console.anthropic.com
ANTHROPIC_API_KEY=sk-ant-your-key
# Optional — defaults to claude-sonnet-4-6 if unset.
ANTHROPIC_MODEL=claude-sonnet-4-6
# Phase 3 (the public Diagnowise API) may add more here.
# AI providers (V2) — see docs/AI_PROVIDER_ARCHITECTURE.md. Unset = Anthropic only, as before.
# Comma-separated chain = failover in order. Per-stage override example below.
# AI_PROVIDER_DEFAULT=anthropic
# AI_PROVIDER_SAFETY_VERIFICATION=openai
# OPENAI_API_KEY=
# OPENAI_MODEL=
# GOOGLE_API_KEY=
# GOOGLE_MODEL=
# AI_LOCAL_BASE_URL=http://localhost:11434/v1
# AI_LOCAL_MODEL=
# AI_LOCAL_API_KEY=
# Patient sign-up is closed until you set this to "true". Only do so AFTER a clinician has
# reviewed docs/PATIENT_COPY_FOR_CLINICAL_REVIEW.md. (UI-level gate; see APPLY notes.)
# PATIENT_SIGNUP_ENABLED=true
# AI-written possible diagnoses for patients are ON by default once patient sign-up is open.
# Set to "false" to switch them off (patients still get the fixed-copy guidance).
# PATIENT_DIAGNOSES_ENABLED=false

=== dependencies ===
package.json {"workspaces":["web","core"]}
core/package.json {"deps":{"zod":"^3.23.8"},"dev":{"@types/node":"^20.14.11","typescript":"^5.5.4"}}
web/package.json {"deps":{"@diagnowise/core":"*","@fontsource-variable/inter":"^5.0.0","@fontsource-variable/manrope":"^5.0.0","@supabase/ssr":"0.5.2","@supabase/supabase-js":"2.45.4","lucide-react":"^0.383.0","next":"^14.2.5","react":"^18.3.1","react-dom":"^18.3.1","zod":"^3.23.8"},"dev":{"@types/node":"^20.14.11","@types/react":"^18.3.3","@types/react-dom":"^18.3.0","autoprefixer":"^10.4.19","postcss":"^8.4.39","tailwindcss":"^3.4.6","typescript":"^5.5.4"}}

=== tests ===
core/test:
anthropic-adapter.test.ts
facilities.test.ts
failover.test.ts
guardrails.test.ts
orchestrator.test.ts
patient-explanation.test.ts
patient-safety.test.ts
provider-adapters.test.ts
provider-registry.test.ts

supabase/tests:
00_local_auth_stub.sql
01_rls_verification.sql
02_patient_layer_rls.sql
03_consent_sharing.sql
04_hospital_safety.sql
05_organization_creation.sql
README.md
full-stack

web/test:
consent.test.ts
fake-supabase.ts
handlers.test.ts
home.test.ts
patient-report.test.ts
signup.test.ts

=== migrations ===
0001_init_schema.sql
0002_functions_triggers.sql
0003_rls_policies.sql
0004_ai_interactions_insert_policy.sql
0005_case_timeline_events_insert_policy.sql
0006_patient_identity.sql
0007_consent_sharing.sql
0008_hospital_safety.sql
0009_organization_creation.sql

=== docs ===
AI_PROVIDER_ARCHITECTURE.md
ARCHITECTURE.md
FACILITY_RECOMMENDATION.md
HOMEPAGE.md
ONBOARDING.md
PATIENT_COPY_FOR_CLINICAL_REVIEW.md
PATIENT_LAYER.md
V2_MERGE_GUIDE.md

=== rate limiting / security headers / CSP in code ===
web/types/database.ts
web/app/actions/consent.ts
web/test/consent.test.ts
web/lib/patient/consent.ts
core/src/provider.ts
core/test/provider-adapters.test.ts
core/test/anthropic-adapter.test.ts
(end)

=== hard-coded secret scan ===
(end secret scan)
```
