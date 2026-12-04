# AI baseline vs. engineered LaundryTrack

Original prompt is in `ai-slop/prompt.txt`. The executable baseline is not deployed. See `public/compare.html` for submitted screenshots and `public/architecture.html` for architecture.

## Ten criteria

| Criteria | AI baseline | Engineered |
|---|---|---|
| Code structure | One HTML file with embedded CSS and JS. | Separate public, frontend, routes, services, middleware, database and tests. |
| Readability | Compact combined markup and script. | Module boundaries and named functions; some service files still compact. |
| Validation | HTML constraints and JS range checks; synthetic submit accepts 0.15 kg. | Server checks active customer, service and 0.1 kg increments; integer centavos. |
| Error handling | Storage read/write handling and input notice. | Centralized HTTP errors, validation responses, API timeout/failure handling. |
| Security | No login or role checks; localStorage is client-controlled. | Session authentication, role checks, password hashing and protected API; public tracking omits customer data. |
| Accessibility | Labels, status notices and focus styles. | Labels, skip link, focus states and live regions; full accessibility audit pending. |
| Responsiveness | Media-query layout and scrollable table; mobile screenshot shows overflow. | Responsive workspace and separate views; order table remains dense on phones. Matching viewport verification pending. |
| Performance | LocalStorage and browser-only operations; no network. | Worker-based SQLite and QR cache; no speed benchmark, no claim of faster response. |
| Tests | No built-in automated test suite. Shared comparison: 3/7 business rules met. | 91 regression tests reported passed on Adrian’s laptop; shared comparison: 7/7 rules met. |
| Documentation | Original prompt and screenshots. | Technical notes, test evidence and architecture; final README pending. |

## Shared workflow comparison

Run `node --test scripts/compare-workflow.mjs` (separate from `npm test`). Uses an actual original baseline script with a minimal DOM adapter and actual engineered services on in-memory SQLite. The synthetic submit bypasses native input constraints intentionally.

| Rule | Baseline | Engineered |
|---|---|---|
| 5 kg at PHP 70/kg = PHP 350 | PASS | PASS |
| Minimum 0.1 kg = PHP 7 | PASS | PASS |
| Reject zero weight | PASS | PASS |
| Reject 0.15 kg after native validation bypass | FAIL | PASS |
| Reject skipping Received to Ready | FAIL | PASS |
| Reject reversing Claimed to Received | FAIL | PASS |
| Reject deletion of Claimed order | FAIL | PASS |

Observed on the reconstructed Phase 11 code: baseline 3/7 rules; engineered 7/7. Re-run locally and save `docs/comparison-test-results.txt`. The full existing 91-test suite was reported passed on Adrian’s machine.

Limitations: matching viewport and device pixel ratio are not yet verified; no performance benchmark or complete accessibility audit. Public screenshot copies use the locally saved evidence without cropping; original evidence remains in docs/screenshots.
