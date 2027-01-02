# Patient portal: readiness for opening

Patient sign-up is **still closed** (`PATIENT_SIGNUP_ENABLED` is not set). This page lists what stands between the current build and opening it, split into what code can fix
and what only people can decide. Nothing here is a promise of safety: it is a checklist with honest statuses. Verified means run or measured; "unrun" means written but not exercised in its real environment.

## What the patient experience is today
Sign up as a patient, describe symptoms, receive (1) urgency guidance in fixed, reviewable wording with a model-free emergency and crisis screen, (2) optionally an AI explanation and possible conditions behind a
fixed banner and disclaimer (switchable with `PATIENT_DIAGNOSES_ENABLED=false`), share a report with one clinician by a code the patient controls and revoke it, see earlier reports, delete a report, download all their data.
Labelling follows the product standard: guidance is *System-derived*, the explanation is *AI-generated*, history entries are *Patient-reported*.

## Code readiness
| Item | Status |
|---|---|
| Audit events written under real RLS (migration 0010, suite 06, mutation-checked) | **Done, verified** |
| Audit failures are loud and stable in logs (`AUDIT_WRITE_FAILED ...`, no case content) | **Done, verified** |
| Per-patient hourly and daily caps on AI reports; emergencies never limited; fails closed if usage unreadable | **Done, verified** (unit tests); caps are env-tunable |
| Patient can delete a report (two-step, scoped to their own row) and download all their data | **Done, verified** (unit tests); not yet exercised against hosted Supabase |
| Trust labels on guidance, explanation and history | **Done**, accessibility-checked in a browser |
| Security headers; CSP in report-only mode | **Done**; CSP enforcement is a follow-up after watching violations |
| CI running typecheck, tests, build and all SQL suites | **Written, unrun** on GitHub |
| Stale copy ("sharing is coming next") corrected | Done |
| **Delete my whole account and all data** | **Not built.** Needs an admin-side deletion with cascade checks; blocker |
| **Retention policy and scheduled purge** | **Not built**; needs a decision on how long reports are kept |
| **Free-text de-identification or stronger disclosure before text goes to an AI provider** | **Not built**; decision needed (see below) |
| Rate limits on the clinician `/api/clinical/*` endpoints | Not built (patients cannot call them); needed before opening to more clinicians |
| `next` and `zod` security upgrades | Not done (major versions; own change) |
| Signed-in patient flow tested end to end against a real Supabase project | **Not done**; everything so far is unit tests, SQL tests on Postgres, and a placeholder-backend browser check |
| Real-model output reviewed for the patient explanation | **Not done** (no live key was available) |

## Decisions and reviews only people can make
1. **Clinical review** of the fixed copy (`docs/PATIENT_COPY_FOR_CLINICAL_REVIEW.md`) **and of a batch of real AI explanations** across varied complaints, by named clinicians.
2. **Legal review**: whether showing possible conditions to patients makes this regulated medical-device software in each launch country; privacy-law obligations (including the Nigeria Data Protection Act, to be confirmed by counsel); consent wording.
3. **Data-processing position**: patient text is sent to a third-party model provider. Decide on provider agreements, whether to de-identify free text first, data residency, and retention.
4. **Incident and escalation process**: who responds if something goes wrong, how a user can report a harmful output, how a model or wording is withdrawn quickly (the kill switch exists; the process does not).
5. **Rollout plan**: recommended as an invite-only pilot with a small cohort first, with usage and safety review before any public opening. There is no invite mechanism yet; the current gate is on or off.
6. **Go or no-go owner** and criteria written down.

## Not part of this phase (and not promised to patients)
Clinician-approved summaries for patients, message requests to hospitals and clinicians, photo upload and analysis, facility recommendations, and any imaging. See `V2_IMPLEMENTATION_ROADMAP.md`.
