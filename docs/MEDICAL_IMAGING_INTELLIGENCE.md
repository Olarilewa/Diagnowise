# Medical Imaging Intelligence: design, models, data and licences

Design document for approval. **No imaging code exists yet** (see `V2_CURRENT_STATE_AUDIT.md`, section 3). Architecture is in `V2_ARCHITECTURE.md`, section 5.
Verification labels: **[verified]** read from a primary source in this audit; **[second-hand]** seen only in a secondary mention; **[unverified]** from general knowledge, must be checked before use.

## 1. Scope and claims policy
- Chest X-ray first. Target findings: pneumonia-related opacity, pleural effusion, pneumothorax, cardiomegaly, pulmonary oedema, consolidation, atelectasis, nodule or mass. These are **targets, not capabilities**.
  A finding is enabled in the product only when our own evaluation supports it.
- Every result shows its validation status: `unvalidated`, `internally-evaluated` or `externally-validated`. Nothing launches above `unvalidated` without evidence.
- Wording rule for the UI: "Model finding: possible right pleural effusion (unvalidated model)". Never "you have", never a diagnosis from a model alone; heat maps are labelled model attention.
- Imaging output may be used in a clinical decision only after clinician review; the review is recorded.

## 2. Model candidates
| Candidate | What it is | Licence | Notes |
|---|---|---|---|
| **TorchXRayVision** | Open library with pretrained chest X-ray classifiers and dataset loaders | Library Apache-2.0; main pretrained weights CC-BY 4.0; individual baseline models each have their own licence; the anatomical-segmentation model's weights are CC BY-NC-SA **[verified: repository `LICENSE`]** | Small enough for CPU inference **[unverified]**. Weights were trained on datasets with restrictive terms; whether those terms reach the weights is a legal question |
| **MONAI** | Apache-2.0 medical-imaging framework | Apache-2.0 **[verified]** | Core repository contains no chest X-ray classifier; its model zoo is separate with separate weight licences **[unverified]**. Useful for pipelines and transforms |
| **CheXNet / CheXpert-trained models** | Research models and challenge entries | Varies; many tied to CheXpert's non-commercial terms | Reference points; check each weight licence **[unverified]** |
| **LingSante-3.1-air-VL** | Open multimodal medical model from inclusionAI (Hugging Face) | Model card lists MIT; **confirm the repository licence file** **[verified card, licence file not independently checked]** | See section 3 |
| General multimodal LLMs (Anthropic, OpenAI, Google) | Hosted models with image input | Commercial APIs | Comparators through the router; send only de-identified or consented images |
Rule from the directive: a general multimodal LLM is **not assumed reliable** for radiological reading. Specialised models are used where they demonstrate better validated performance in our evaluation.

## 3. LingSante-3.1-air-VL: assessment
**What I verified on its Hugging Face model card:** it exists and is published by inclusionAI; about 124B parameters in total with about 5.5B active (mixture of experts); accepts text and images with a long context window;
the card lists an MIT licence; it describes itself as a research model, not a medical device, and says it must not be relied on to diagnose, prescribe or triage on its own, that benchmark results do not establish clinical effectiveness,
that patient data must be protected, and that tools and search results need least-privilege handling and can carry malicious instructions. Its reference serving setup uses multi-GPU tensor parallelism with SGLang, requires `trust_remote_code`
and uses a development container tag and a custom engine fork.
**What I could not verify:** the benchmark numbers (they are published as an image I could not read), any independent evaluation (the one article I found was a news item about the developer's own claims, titled around clinical proof being a separate matter),
the definition of the "AFUMED" benchmarks (the names appear in the developer's own model cards, so they look in-house), the training data, and whether any evaluation set overlaps its training data (contamination).
**View:** a serious candidate to evaluate, not a foundation to build on.
- Fit: an OpenAI-compatible server for it can be reached through our existing `local` provider kind once image attachments exist (phase 4). It would also be a useful comparator for report drafting and image-grounded reasoning.
- Strengths worth testing: report-style output (Findings and Impression), combined image and context reasoning, MIT licence.
- Concerns: self-reported results on benchmarks the developer controls; unknown training data; model-written reports can invent findings; a very large model is expensive to host, which matters for hospital self-hosting in low-resource settings;
  custom code and dev tags are a supply-chain risk and must be pinned and reviewed; a hosted API sends images to a third party; skin and report capabilities carry the same bias and regulation concerns we already documented.
- **Adoption gate:** (1) licence file and weights terms confirmed; (2) our own evaluation on permitted data shows finding-level performance, calibration and a low rate of invented findings on normal studies; (3) behaviour on poor-quality and out-of-scope images;
  (4) subgroup and site generalisation where data allow; (5) data-handling class satisfied; (6) cost per study at realistic hardware; (7) supply-chain review. Until then it is `unvalidated` and never the only reader.

## 4. Datasets and their terms
| Dataset | Access and terms | Status |
|---|---|---|
| **MIMIC-CXR v2.0.0** (PhysioNet) | Credentialed access; signed data use agreement; PhysioNet Credentialed Health Data License 1.5.0; users agree not to share the data or re-identify anyone and to publish their code | **[verified]** |
| **CheXpert** (Stanford AIMI) | Free for non-commercial research; commercial use needs a separate arrangement | **[second-hand]** (Stanford AIMI dataset page as quoted in search results; read the agreement itself) |
| **VinDr-CXR** (PhysioNet) | Hosted on PhysioNet as a credentialed dataset | **[second-hand]**; read the licence on the page |
| **NIH ChestX-ray14** | Distributed by the NIH Clinical Center via a file-sharing link | Terms **[unverified]**; the page is dynamic and was not read |
Public availability is not permission to train or to use commercially. Credentialed datasets may be used only by credentialed people for the stated research purposes; we keep results aggregated and never redistribute images or send them to external AI services
(confirm PhysioNet's current guidance on external AI use before any such step **[unverified]**). **All four are largely US, Vietnamese or other non-African sources.** Performance in African clinical settings is unknown and needs local, ethically approved validation partners.

## 5. Evaluation plan (feeds phase 3 and phase 5)
Per-finding sensitivity, specificity, AUROC, precision and recall with confidence intervals; calibration; localisation where boxes or masks exist; image-quality-failure detection; invented-finding rate on normal studies; stability across views and acquisition settings;
external-site generalisation; subgroup performance (age, sex, portable vs fixed, device). Reference standard: expert annotation, not model agreement. Results are versioned and shown with their dataset and date. Benchmark accuracy is never described as clinical safety.

## 6. Risks
Dataset bias and label noise (labels from text mining are imperfect); shortcut learning on markers or devices; overconfidence; hallucinated findings in language models; automation bias in users; image identifiers burned into pixels; cost and hardware limits; weight-licence uncertainty;
regulatory status. Mitigations: specialised baseline plus ensembles, calibration reporting, quality gates, mandatory human review, de-identification, pinned and reviewed model code, legal review, honest labelling.

## 7. Regulatory and privacy notes (to be confirmed by counsel)
Software that analyses medical images to detect findings is likely to be regulated as a medical device in many jurisdictions; the intended purpose, claims and labelling decide. Diagnowise must run in research or decision-support mode with explicit labelling until an assessment says otherwise.
In Nigeria the regulator and data-protection law (NAFDAC for devices, the Nigeria Data Protection Act for personal data) are the starting points **[unverified in this audit]**. Do not claim compliance without a written assessment. Document data residency and cross-border transfer for any external processing.

## 8. Not decided
Hosting for inference (CPU baseline vs GPU), choice of DICOM de-identification library and its licence, storage retention periods, whether to pursue credentialed access, and who the clinical imaging advisors are.
