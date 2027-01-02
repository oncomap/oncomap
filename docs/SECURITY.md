# OncoMap - Security & Data-Classification Policy

The Atlas publishes dataset metadata and aggregate research summaries. Protect source-registry credentials and contributor identity. Keep controlled-access data outside the site. This document is the
lightweight threat model, the data-classification policy, and the secrets
procedure.

Companion: `docs/DATA_SOURCES.md §8` (access & compliance notes),
`docs/OncoMap-SPEC.md §5` (curation trust gate).

---

## 1. Data-classification policy (the load-bearing rule)

Every dataset OncoMap catalogs is classified by the **access** of its underlying
data. This single field governs what we are allowed to store.

| Class (`access`) | What it means                             | What OncoMap stores                                                                     | Never stores                                                                |
| ---------------- | ----------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `open`           | Public, no auth to retrieve               | Full metadata **+ resolvable accession/DOI links**                                      | The primary data itself                                                     |
| `controlled`     | Requires approval (dbGaP, some HTAN/TCGA) | Metadata **+ a pointer + the access mechanism** (e.g. "dbGaP phsXXXXXX; apply via DAC") | Any resolvable link to the protected payload, credentials, or mirrored data |
| `on_request`     | Available by contacting the authors       | Metadata + contact route noted in `reuse_notes`                                         | Mirrored data                                                               |

**Bright line:** _only `access: open` data is ever cataloged with a resolvable
link._ Controlled-access datasets are recorded as **pointers with the
access-mechanism noted, never mirrored** (DATA_SOURCES §8).

**Corollaries**

- OncoMap never re-hosts or re-processes primary data (SPEC §2, out-of-scope).
- No clinical or patient-identifiable data enters a record - not in `title`,
  `reuse_notes`, or any field. Records describe _datasets_, not subjects.
- A record's `accession` list for a `controlled` dataset holds the **registry
  pointer** (e.g. `phs001234`), which is itself public metadata - not a data URL.

---

## 2. Lightweight threat model

Scope is a public, versioned metadata repository built by machine-draft +
human-review, published to GitHub and (later) Zenodo/Pages.

| #   | Threat                                                | Vector                                                         | Mitigation                                                                                                                                                                      |
| --- | ----------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | **Controlled-access data leaks into the catalog**     | A curator/extractor pastes protected content or a working link | Data-classification policy (§1); `access` is required by schema; review gate (SPEC §5); PR review checks class before merge                                                     |
| T2  | **Secret committed to git**                           | API key in a record, script, or `.env`                         | `.env` gitignored; `.env.example` only; secret-scan hook on edits; pre-commit `check-added-large-files` + secret patterns; secrets live in the environment, never in `records/` |
| T3  | **Machine-drafted junk erodes trust**                 | Hallucinated accession / wrong platform merged as fact         | Nothing ships `verified` without human review **and** a resolvable accession (SPEC §5, enforced structurally in `build/validate.py`)                                            |
| T4  | **Supply-chain / dependency tampering**               | Malicious transitive dep in the tiny Python toolchain          | Deps pinned via `uv.lock`; minimal dependency surface (jsonschema, pyyaml); Dependabot/`uv lock` review on bumps                                                                |
| T5  | **Source-registry credential abuse / rate-limit ban** | Key checked into a public repo, or unthrottled scraping        | Keys in env only (T2); respect documented rate limits (§4); read-only tokens with least scope                                                                                   |
| T6  | **Malicious contribution via PR**                     | Poisoned record or workflow change from a fork                 | CI runs validation on PRs; workflow changes require maintainer review; no secrets exposed to `pull_request` from forks                                                          |

Out of threat scope (by design): DDoS/availability of a live service (there is
none - artifacts are static), and anything touching primary data (never held).

---

## 3. Secrets procedure

**What needs secrets:** querying source registries during extraction and
verification - **not** publishing (the catalog itself is public metadata).

- Credentials live **only** in a local, gitignored `.env` (template:
  `.env.example`) or in CI/GitHub Actions **encrypted secrets** - never in
  `records/`, `schema/`, `vocab/`, or any tracked file.
- Tokens are **read-only** and least-scope (e.g. an NCBI key for rate, not
  write access).
- Rotate on suspected exposure; if a secret is ever committed, treat the key as
  compromised - **rotate first**, then scrub history.
- The provisioned keys (see `.env.example`): `NCBI_API_KEY`,
  `SYNAPSE_AUTH_TOKEN`, `ZENODO_TOKEN`.

## 4. Rate limits & source etiquette

- **NCBI E-utilities:** ≤ 3 req/s without a key, ≤ 10 req/s with
  `NCBI_API_KEY`. Extraction tooling must throttle and back off.
- **Synapse / BigQuery (HTAN):** require auth; used read-only for metadata.
- **OLS4 / OncoTree:** used only by `vocab/build_vocab.py` at snapshot-refresh
  time, not per-record - negligible load.

## 5. Contributor identity & provenance

- Contributions arrive as GitHub PRs; authorship is the git identity.
- Curation status changes (`machine_draft → human_reviewed → verified`) are
  traceable through commit history and PR review - the human gate is auditable.
- `last_verified` records when a `verified` record's accession was last
  confirmed resolvable, making staleness visible (SPEC §7 metadata-rot guard).

---

## 6. Enforcement status

| Control                                                            | Mechanism                                    | Status                                                                     |
| ------------------------------------------------------------------ | -------------------------------------------- | -------------------------------------------------------------------------- |
| `access` present on every dataset                                  | JSON Schema (`required`)                     | ✅ enforced                                                                |
| `verified` ⇒ resolvable accession + `last_verified` + source paper | `build/validate.py` Layer 2                  | ✅ structural (live dead-link check)                            |
| No secrets in tracked files                                        | `.gitignore` + `.env.example`                | ✅ in place                                                                |
| Secret-pattern / large-file scan on commit                         | pre-commit hooks (`.pre-commit-config.yaml`) | 🟡 large-file + yaml/json checks active; dedicated secret-scan hook to add |
| Controlled-data bright line                                        | This policy + PR review                      | 🟡 policy + human review (no automated content classifier)                 |

Gaps are intentional and phase-appropriate for a metadata repo; they are logged
here rather than silently skipped.

---

## 7. Public Atlas security

The production host serves an allowlisted static release from `_site/`. The catalog, public study and trial metadata and derived summary tables are visible to everyone, including through JSON downloads. Source links indicate where to request access. The primary files remain at the source. The two evidence tables use local case labels and omit case-specific GDC query filters. Links to the original public literature and manifests remain visible.

The browser loads same-origin data using GET without credentials. The release excludes sign-in, saved records, projects, reviews, file inputs, developer access and write endpoints. Contact uses a mail link. Only explicit public routes rewrite to the app. Catalog searches and statistics run locally. Treat shared URLs as public and avoid entering personal information.

The host enforces a restrictive CSP that excludes inline code, frames, embedded objects and form submissions. The application contains no third-party scripts, cookies or analytics. The build verifies asset and section digests, checks data counts and spatial record identity, and scans for unexpected identifiers and private handlers. Review content changes and source links manually as well. An integrity check cannot decide whether a source is suitable for publication.

The earlier `web/` client remains covered by its original tests and is excluded from deployment. See [the release procedure](DEPLOY.md) for preview verification and recovery.

## Reviewing CI actions

Both [validation](../.github/workflows/validate.yml) and [freshness](../.github/workflows/freshness.yml)
use full commit hashes. The adjacent version comments identify the upstream releases.
Each action declares `node24`. The web tests also install Node.js 24 for npm and Vitest.

| Action | Release | Reviewed commit |
| --- | --- | --- |
| actions/checkout | [v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) | [`3d3c42e5aac5ba805825da76410c181273ba90b1`](https://github.com/actions/checkout/commit/3d3c42e5aac5ba805825da76410c181273ba90b1) |
| actions/setup-node | [v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0) | [`8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`](https://github.com/actions/setup-node/commit/8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce) |
| actions/upload-artifact | [v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) | [`cf430e030ddbb5b0abf93d22962f4752f3646cd9`](https://github.com/actions/upload-artifact/commit/cf430e030ddbb5b0abf93d22962f4752f3646cd9) |
| astral-sh/setup-uv | [v10.4.2](https://github.com/astral-sh/setup-uv/releases/tag/v10.4.2) | [`36300bab3f61b84e19f32b6bd26b7897f3c7e951`](https://github.com/astral-sh/setup-uv/commit/36300bab3f61b84e19f32b6bd26b7897f3c7e951) |

For each update, resolve the upstream release tag, verify the signed commit
and check the runtime, inputs and entry points in the pinned action manifest.
Review changes to credential handling, tool downloads, caches and artifact
paths. Keep token permissions at `contents: read` and disable checkout credential
persistence. Run the PR checks and inspect the logs for runtime warnings.
The weekly sweep uses the same three actions as the validation job.

## Reporting a vulnerability

Report suspected security issues privately by email to <security@oncomap.org>,
via a GitHub security advisory on <https://github.com/oncomap/oncomap>
(Security -> Report a vulnerability), or via the contact address on
<https://www.oncomap.org/contact>. Please do not open a public issue for a
security report.
