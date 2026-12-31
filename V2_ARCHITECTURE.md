# Diagnowise V2: Target Architecture

Companion to `V2_CURRENT_STATE_AUDIT.md`. This is a **design for approval**, not a description of built software. Nothing here exists yet unless
the "today" column says so. Where a fact could not be verified it is marked **[unverified]**.

## 1. Principles
1. **One reasoning engine.** `@diagnowise/core` stays the only reasoning engine. The other engines feed it structured inputs and consume its outputs; none duplicates it.
2. **Observation, interpretation, diagnosis stay separate** all the way through the data model and the UI. An imaging model's output is an *observation*,
   never a diagnosis. Only a clinician's action creates a confirmed diagnosis.
3. **Shared contracts.** One schema per concept (case, finding, evidence item, knowledge entity, provenance), defined once, validated at every boundary.
4. **Fail closed, say so.** A model that cannot meet a task's requirement (modality, schema, safety check) produces an explicit error, never a quiet substitute.
5. **Provenance everywhere.** Every stored fact records where it came from: user-reported, clinician-confirmed, AI-generated, imaging-model, source-extracted, system-derived.
6. **No access is invented.** Anything needing credentials, licences or institutional approval gets an abstraction now and a documented blocker.

## 2. Existing module to target engine
| Today | Becomes |
|---|---|
| `core/src/stages/*`, `orchestrator.ts` | Engine 1, kept; extended with new input classes (imaging findings, evidence, knowledge) |
| `core/src/provider*.ts`, `providers/*`, `provider-registry.ts` | Model capability registry and router (section 3) |
| `core/src/patient-safety/*` | Patient-facing layer of Engine 1; unchanged contract |
| `core/src/facilities/*` | Part of Engine 5 (hospital directory), awaiting data |
| `web/lib/clinical/*`, `web/app/api/clinical/*` | Public clinical API v1 (versioned, key-authenticated, rate limited) |
| `supabase/migrations/0008` (signals) | Engine 5 hospital safety, needs screens |
| `knowledge/`, `evaluation/`, `integrations/` (placeholders) | Engines 4, evaluation lab, and Engine 5 integrations |
| **new** `services/imaging/` | Engine 2, independently deployable Python service |
| **new** `core/src/evidence/`, `services/evidence-worker/` | Engine 3 |
| **new** `core/src/knowledge/` plus tables | Engine 4 |

## 3. Multimodal contract and capability-aware routing (foundation for Engines 1 and 2)
**Today:** text in, text out. **Change (backward compatible):**
- `CompletionRequest` gains optional `attachments: { kind: "image"; mediaType; data | storageRef; role }[]`. Existing callers are unaffected.
- `ModelProvider` gains optional `capabilities: { input: ("text"|"image"|"document")[]; structuredOutput; maxContextTokens; toolUse; dataHandling }`.
  Providers without it are treated as text-only, so nothing existing breaks.
- A **router** resolves *task requirements* to a provider: required modalities, minimum context, structured output, data-handling class
  (`identifiable-ok | de-identified-only | public-only`), then preference by validated quality, cost, latency and reliability.
  If no provider qualifies it throws `CapabilityError`. It **never** substitutes a model lacking a required modality.
- Data-handling class is enforced here: a provider flagged third-party-hosted cannot receive an image whose study is not marked de-identified.
- Anthropic, OpenAI and Google all publish image-input APIs **[unverified against current docs; confirm in phase 4]**. Local servers vary.

## 4. Engine 1: clinical reasoning (changes)
- **Diagnosis state model** replaces the single `category`: `possible` (AI), `differential`, `working` (clinician-selected), `confirmed` (clinician), `ruled_out` (clinician, with reason),
  `unresolved`. Transitions are clinician-only; the AI can only create or re-rank `possible` and `differential`. Needs migration plus UPDATE policy plus audit event.
- **Reassessment** becomes versioned: each analysis is a numbered *run* tied to the inputs it used; results link to a run and are marked `superseded_by` rather than
  duplicated. The UI shows what changed since the previous run. (Fixes F4.)
- **Working diagnosis** is set by the clinician action above, which also makes contradiction detection reachable (fixes F1).
- **Bias and closure checks**: extend the contradiction stage (or add a sibling stage) for anchoring and premature closure, using explicit evidence (e.g., findings
  not addressed by the working diagnosis); report as prompts for human review, never as accusations.
- **Audit**: add the INSERT policy on `audit_logs` and make audit failure loud for clinician-facing actions (fixes F2).

## 5. Engine 2: medical imaging intelligence
```
Browser ──upload──▶ Next.js (auth, size/type pre-check) ──▶ private Supabase Storage (RLS, signed URLs)
                                        │ study record (status: received)
                                        ▼
                     services/imaging  (Python, FastAPI, container; NOT on Vercel)
   ingest ▶ de-identify DICOM ▶ validate/quality gate ▶ preprocess ▶ model adapters ▶ structured findings
                                        │ ImagingFindings JSON (shared schema, model+version, validation status)
                                        ▼
        core reasoning (findings as typed observations)  ◀──  clinician review & correction in the imaging workspace
```
- **Why a separate service:** PyTorch, DICOM and GPU or CPU inference do not belong in a serverless Next.js app; the contract is a JSON schema shared with TypeScript
  and checked by a contract test in CI.
- **Inputs:** DICOM (preferred), PNG, JPEG. Reject non-images, corrupt files, wrong modality or body region, and non-diagnostic quality **with a reason**, not a guess.
  Keep view position (PA/AP/lateral), orientation, pixel spacing, and acquisition metadata where present.
- **De-identification on ingest:** strip patient identifiers from DICOM tags and any burned-in text check before anything leaves the service; keep a salted study reference only.
- **Model adapters** behind one interface (`analyze(study) -> Findings`), each declaring modality, supported findings, licence, version and validation status.
  Baseline candidate: TorchXRayVision densenet (library Apache-2.0; main weights CC-BY 4.0 per its LICENSE). Comparators: general multimodal LLMs through the router,
  and **LingSante-3.1-air-VL** (see `MEDICAL_IMAGING_INTELLIGENCE.md`). A model is adopted for a finding **only if our own evaluation supports it**.
- **Output contract (every analysis):** study id, modality, region, view, quality grade with reasons, findings (name, present/absent/uncertain, probability or score,
  calibration note, location as box or mask where supported), limitations, model name and version, timestamp, validation status (`unvalidated | internally-evaluated | externally-validated`), review status.
  Heat maps are labelled as model attention, never as proof.
- **Into the reasoning engine:** findings enter the case as `observation` items tagged `source: imaging_model`; the prompt instructs the model to treat them as uncertain
  inputs that can support, contradict or change the differential. The UI lists, side by side: model findings, clinician-supplied information, AI interpretation, clinician-confirmed findings.
- **Scope:** chest X-ray first; the adapter and schema are modality-neutral so CT, MRI, ultrasound and mammography can follow later. Not built now.

## 6. Engine 3: evidence intelligence
- **Sources** (all to be re-verified for terms before use): PubMed and Europe PMC (metadata, abstracts, open-access full text only), Crossref, OpenAlex, ClinicalTrials.gov,
  WHO and public-health guideline repositories. Europe PMC and publisher terms on bulk retrieval, text mining and reuse must be read before any ingestion **[unverified]**.
- **Pipeline:** query planning (keyword + semantic), retrieval, source validation (resolve DOI or PMID against the registry; confirm title, authors, year match),
  study-type classification, retraction and correction check, passage extraction, evidence grading, then **claim-support verification** (does the passage actually support the claim?).
- **Data:** `evidence_sources` (identifiers, metadata, licence, retrieval date, version, retraction status), `evidence_passages`, `evidence_claims` (claim, source, support verdict, verifier, reviewer).
- **Hard rules:** no citation is shown unless its identifier resolved; no passage is stored beyond what its licence allows; unsupported claims are dropped, not softened; low-certainty and conflicting evidence are labelled, not hidden.
- **OpenEvidence:** no scraping, no dependency; a separate collaboration plan is documented later.

## 7. Engine 4: clinical knowledge graph and Atlas
- **Model:** `knowledge_entities` (typed), `knowledge_relationships` (typed vocabulary, direction, evidence link), `knowledge_versions`, provenance columns on both
  (source kind: expert-verified, contributor-submitted, source-extracted, AI-generated; reviewer; verification status; dates; jurisdiction; evidence level; licence; correction history).
- **Reasoning use:** query API such as `neighbours(entity, relation)` and `explainPath(a, b)`; the reasoning engine receives *cited* graph facts as context, flagged by provenance level.
- **Atlas:** public pages generated from verified and proposed entities; unverified content is visibly labelled; each page links its sources.
- **Terminologies:** prefer openly licensed vocabularies first; check SNOMED CT, RadLex, LOINC and ICD terms before adopting any **[unverified]**.
- **OnCo:** pattern reference only; no code or data copied. See `ONCO_CODE_ADAPTATION_AND_LICENSING.md`.

## 8. Engine 5: clinical workflow intelligence
- **Hospital portal:** build real screens over migration 0008 (signals, department summaries with small-group suppression, review workflow), add departments and clinician membership
  with **admin approval to join**, and a hospital-side audit view. Signals stay pattern-level and never name a clinician as at fault.
- **Interoperability:** FHIR R4 mapping layer in `integrations/fhir/` behind interfaces (Patient, Encounter, Condition, Observation, ImagingStudy, DiagnosticReport, ServiceRequest), read-only first.
  SMART on FHIR launch and CDS Hooks as thin adapters. DICOMweb for the imaging service.
- **Epic:** treated as one FHIR server among others. Sandbox access, program names, fees, review requirements and production-connection rules at fhir.epic.com and open.epic.com
  were **not verified in this audit**; they must be read from the primary pages and from Epic directly before Phase 7. A sandbox is not authorization to touch real patient data.

## 9. Cross-cutting
- **Data classes and boundaries:** public knowledge; patient-identifiable; hospital; research; evaluation; AI-generated. Each table and bucket is tagged with one class; the router and exporters enforce it.
- **Security backlog first (roadmap phase 1):** audit insert policy, rate limiting and quotas, security headers, dependency upgrades, CI.
- **External developer API:** `/api/v1/*`, API keys (hashed, scoped, revocable), per-key rate limits and usage metering, request validation, audit logging, OpenAPI document, versioning policy;
  the existing `/api/clinical/*` stays working during a deprecation window. An MCP interface only after the REST API is stable.
- **Evaluation lab:** versioned cases, provider-comparison runs, calibration and hallucination metrics, failure registry, human review. Built before any imaging model is trusted.
- **Deployment:** web on Vercel (as now); imaging and evidence workers as containers on a host with the needed CPU or GPU; Supabase for data and storage; secrets in each platform's secret store.

## 10. Decisions needed from the product owner
1. Approve the **foundation repairs first** (F1 to F7) before new engines.
2. Approve the **diagnosis state model** and clinician-only transitions.
3. Approve a **separate Python imaging service** and its hosting choice (CPU baseline vs GPU).
4. Approve **OnCo as pattern reference only** (no code or corpus copied).
5. Approve **LingSante as an evaluation candidate**, not a foundation.
6. Approve upgrading **Next.js** across a major version as its own change.
7. Name who will do **clinical review** and who will give **legal review** (device regulation, privacy law) in the launch countries.
8. Confirm whether to apply for **credentialed datasets** (MIMIC-CXR, VinDr-CXR) under an institutional affiliation.
