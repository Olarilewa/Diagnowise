# Diagnowise V2: Implementation Roadmap

Sequenced by dependency, not by appeal. Each phase ends with its tests green, the app buildable and deployable, docs updated, and a review checkpoint. No dates are given: effort depends
on team size and on external approvals that are outside the code. Directive phase letters (A to G) are shown for traceability.

**Reordering from the directive, and why:** (1) repairs come before new engines because three of them (F1 to F3) break the reasoning loop the new engines plug into;
(2) a small evaluation harness comes *before* imaging, because no model, including LingSante, should be adopted without our own measurement.

| # | Phase | Directive | Depends on | Size |
|---|---|---|---|---|
| 0 | Audit and architecture (this document set) | A | none | done |
| 1 | Foundation repairs and hygiene | B | 0 | M |
| 2 | Reasoning state model and reassessment | B | 1 | M |
| 3 | Evaluation lab skeleton | G (early) | 1 | M |
| 4 | Multimodal contract and capability router | B | 1 | M |
| 5 | Medical imaging (chest X-ray) | D | 3, 4 | L |
| 6 | Knowledge graph, evidence, Atlas | C | 2 | L |
| 7 | Clinical workflow: hospital portal, FHIR, Epic sandbox | E | 2, 5 for imaging signals | L |
| 8 | Patient and developer ecosystems | F | 1, 6, 7 | M |
| 9 | Full evaluation, security testing, controlled deployment | G | all | L |
Phases 5 and 6 can run in parallel once 2, 3 and 4 are done.

## Phase 1: Foundation repairs and hygiene
**Scope:** `audit_logs` INSERT policy plus loud failure for audited actions (F2); dependency upgrades with `next` as its own change (F5); per-user and per-key rate limits and daily
model-call quotas on every endpoint that triggers a model (F6); security headers and a CSP (F8); GitHub Actions running typecheck, JS tests and the SQL suites (F7);
CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, issue and PR templates; correct the earlier docs that overstate audit logging (F12).
**Exit:** audit rows demonstrably written under RLS (new SQL test); `npm audit` shows no critical or high advisory that is applicable, or each is documented as not applicable; CI green on a pull request; limits proven by tests.
**Risk:** the Next.js major upgrade may change middleware, server actions or caching; do it alone, behind the full test suite and a manual smoke test of auth, case creation and the patient flow.

**Progress on phase 1:** the patient-portal slice is done (F2, patient-path F6, partial F7, F8 and F11); see `PATIENT_PORTAL_READINESS.md`. Still open in phase 1: dependency upgrades (F5), clinician-endpoint limits, governance files, account deletion and retention.

## Phase 2: Reasoning state model and reassessment
**Scope:** diagnosis states (`possible, differential, working, confirmed, ruled_out, unresolved`) with clinician-only transitions, UPDATE policy limited to the case's clinician, audit events, UI actions in the workspace (F3); this also
sets `working_diagnosis`, making contradiction detection reachable (F1); versioned analysis runs with `superseded_by` and a "what changed" view (F4); anchoring and premature-closure prompts.
**Exit:** SQL tests that only the case's clinician can change state; an end-to-end test that confirming a diagnosis triggers contradiction analysis on the next run; re-running never duplicates visible rows; the full previous suite still passes.

## Phase 3: Evaluation lab skeleton
**Scope:** `evaluation/` with versioned case format, a runner that replays cases through any configured provider, metrics (differential quality, dangerous-diagnosis recall, red-flag detection, calibration, over-confidence, a hallucination
check), a results store, a failure registry, regression gating in CI on a small synthetic suite. Real model runs are manual and need provider keys.
**Exit:** two providers compared on the same cases with a reproducible report; the CI suite runs offline with the mock provider. **Blocker:** meaningful clinical cases need clinician authorship or review; synthetic cases prove the harness, not clinical quality.

## Phase 4: Multimodal contract and capability router
**Scope:** optional attachments and capabilities per `architecture 3`; adapters for image input (Anthropic, OpenAI-compatible, Google); router with `CapabilityError` and data-handling classes; private storage bucket with RLS and signed URLs; upload validation (type, size, content sniffing), metadata stripping for photos.
**Exit:** a text-only provider is refused for an image task with an explicit error (test); an unmarked image cannot be routed to a third-party-hosted model (test); upload rejects unsupported and malicious files (tests). **Blocker:** live adapter checks need provider keys.

## Phase 5: Medical imaging, chest X-ray
**Scope:** `services/imaging` (ingest, de-identification, quality gate, adapters, structured findings); TorchXRayVision baseline adapter; comparator adapters through the router; findings enter the case as typed observations; imaging workspace (viewer, metadata, findings with uncertainty, clinician review and correction); imaging evaluation on permitted data.
**Exit:** invalid or low-quality images rejected with reasons; model failure handled visibly; findings schema validated across the TypeScript and Python boundary; evaluation report per finding on at least one dataset we are permitted to use, with the validation status shown to users as `unvalidated` unless and until external validation exists.
**Blockers:** credentialed dataset access (MIMIC-CXR, VinDr-CXR) requires a signed data use agreement and institutional affiliation; a hosting decision for inference; legal review of weight licences; clinical advisors to label and review.

## Phase 6: Knowledge graph, evidence, Atlas
**Scope:** knowledge tables and provenance workflow; query API for the reasoning engine; evidence retrieval with identifier resolution and claim-support verification; Atlas pages for an initial small set of concepts (e.g., pneumonia, pleural effusion, pneumothorax, cardiomegaly); contribution and review workflow.
**Exit:** every Atlas claim shows a resolvable source; a fabricated identifier is rejected (test); unverified content is visibly labelled; contributions cannot become "verified" without a reviewer.
**Blockers:** source-term review (Europe PMC, publishers, vocabularies); expert reviewers for any content marked verified; no OnCo corpus is used.

## Phase 7: Clinical workflow intelligence
**Scope:** hospital portal screens over migration 0008; departments and clinician membership with admin approval; FHIR mapping layer; SMART on FHIR launch; CDS Hooks service; Epic sandbox exploration.
**Exit:** signals displayed at pattern level with small-group suppression; membership cannot be self-granted; FHIR round-trip tests against a public test server; Epic claims only after a documented sandbox test. **Blockers:** Epic registration and review, hospital agreements, privacy approvals.

## Phase 8: Patient and developer ecosystems
**Scope:** clinician-approved summaries for patients; message requests with spam limits; photo upload (patient-side) only after phase 4 and with the policy decided in section 5 of the architecture; API-key management, `/api/v1`, OpenAPI, developer docs, contribution flows.

## Phase 9: Evaluation, hardening, controlled deployment
Full regression and benchmark runs, imaging evaluation, citation validation, penetration testing, independent clinical review, documented limitations, monitoring and incident procedures, privacy and device-regulation assessments in each launch country.

## Standing rules (every phase)
Typecheck, core and web tests, SQL suites, build, and the new module's tests run and reported honestly; migrations only, never manual schema edits; RLS never weakened; backward compatibility or a documented deprecation; docs updated in the same change; capability claims only after verification.
