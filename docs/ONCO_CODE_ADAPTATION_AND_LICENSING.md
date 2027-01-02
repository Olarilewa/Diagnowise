# OnCo: code adaptation and licensing review

**Status: no OnCo code or data has been copied, adapted or used in Diagnowise.** This is a pre-use review.
Reviewed: `github.com/judegomila/OnCo`, shallow clone, December 2026. Licence terms below were read from the repository files; everything else is labelled.

## 1. What OnCo is
An oncology-only knowledge platform: a Next.js site backed by a large curated record set stored as TypeScript data files in git, with a build-time graph, a static JSON and Markdown API, RDF output, an MCP server and CLI, and many
validation scripts (hundreds of scripts, about 19,000 records per its README; I did not count them). Its README says the content is a work in progress and must be verified at source.

## 2. Licences (verified from the repository)
| Part | Licence | Evidence |
|---|---|---|
| Code | MIT, "Copyright (c) 2026 OnCo" | `LICENSE` |
| The corpus: `src/data/` (text, structure, curation, derived files) | **CC BY-NC 4.0** (non-commercial) | `LICENSE-DATA`; README states commercial users must contact OnCo and pay for the data |
| `public/` (about 16,700 files: images and other assets) | **Not stated per file.** Treat as not MIT until individually checked | Not verified |
| Third-party npm dependencies | Own licences | Not reviewed |

MIT is compatible with Apache-2.0 for incorporating code, provided the MIT copyright and permission notice travel with anything copied. The data licence is **not** compatible with a commercial deployment.
Note: corpus files are `.ts` files. A file extension does not make it code; anything under `src/data/` is CC BY-NC.

## 3. Fit with Diagnowise
Mismatch: OnCo is oncology-specific, file-based and static; Diagnowise needs a general clinical graph in Postgres with row-level security, a review workflow and provenance states. Its corpus is not clinically
validated by its own statement, and our provenance rules would classify most of it as source-extracted or AI-assisted, not expert-verified. So the reusable value is **architectural**.

## 4. Component decisions
| Component (path) | What it offers | Decision |
|---|---|---|
| Corpus (`src/data/**`) | Records | **Do not use.** CC BY-NC; no clinical validation; wrong scope |
| `public/**` assets | Images and files | **Do not use** without a per-file licence check |
| Schema-first entity model (`src/lib/schema.ts`) | Zod definitions of kinds and relation fields | **Reimplement the idea** for our vocabulary; our entities and relations differ |
| Graph builder and referential checks (`src/lib/graph.ts`, about 170 lines) | Build-time validation of ids and references, backlinks | **Reimplement the idea** as database constraints and a CI validator; candidate for adaptation only after a per-file review |
| Validation gate scripts (`scripts/`) | Automated checks on every contribution | **Pattern to follow**: our own validators in CI |
| Static JSON and Markdown "context" API | Machine-readable per-entity output | **Pattern to follow** for the Atlas export |
| MCP server and CLI (`packages/`, `mcp/`) | Tool interface over the corpus | **Pattern to follow later**, after the REST API is stable |
| Data-source and licence inventory (`docs/DATA-SOURCES.md`) | A register of source terms | **Pattern to follow**; its legal statements are second-hand and must be re-verified before we rely on any |
| Contribution docs (`CONTRIBUTING.md`, `AGENTS.md`) | Workflow ideas | **Inspiration only**; write our own |

## 5. If any code is ever copied (procedure)
1. Record file path, commit hash and date in this document. 2. Confirm the file is under the MIT licence and contains no embedded data, trademarks or third-party snippets. 3. Review its dependencies.
4. Keep the MIT notice with the file or in `THIRD_PARTY_NOTICES.md`. 5. Add tests. 6. Re-read the licence files at that commit.

## 6. Never
Import `src/data/**`; mix the corpus into commercial deployments without written permission from OnCo; scrape the live site as a data source; imply OnCo endorsement.

## 7. Not verified
Per-dependency licences; the provenance of `public/` assets; whether any `src/lib` file embeds corpus text; whether OnCo's source-licence statements are accurate.
