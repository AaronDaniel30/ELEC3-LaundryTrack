# Final verification and defense evidence

Status recorded 4 December 2026 from supplied logs and screenshots; not an independent audit of the current remote repository.

| Item | Evidence / state |
|---|---|
| Regular suite | Phase 12 terminal: 91 passed, 0 failed. Run again after Kaela's contribution (expected 93 if both tests merged). |
| Comparison | Reconstructed earlier version: baseline 3/7, engineered 7/7. Run again on current main. |
| Database | Local: 63 users, 33 orders, 22 payment records, integrity OK, 0 foreign key violations. Fresh deployment target: 60 users, 30 orders, 20 synthetic payment attempts. Verify live counts. |
| Render | Public URL supplied; webhook route reached and returned 401. Verify health and public Architecture/Compare pages on final deployment. |
| Xendit | Standalone staging checkout and local integrated paid record shown. Webhook authentication failed (401); Xendit dashboard error blocked token configuration. Manual refresh is implemented; test on deployed site. |
| QR | Local PNG generation verified. Public HTTPS deep link needs an actual phone scan after deployment configuration. |
| Reports | Local sales of PHP 350 and Chrome print preview shown; API role and CSV tests passed. |
| Mobile/accessibility/performance | Mobile screenshot exists; dense order table and exact viewport matching remain concerns. No full accessibility or speed audit. |

## Final evidence to collect

- [ ] `git --no-pager log -5 --oneline`: confirm Phase 12, architecture/compare and Kaela's actual PR are merged.
- [ ] `npm test` with final pass/fail summary saved to `docs/test-results.txt`; screenshot `docs/screenshots/testing/final_test_results.png`.
- [ ] `node --test scripts/compare-workflow.mjs` saved to `docs/comparison-test-results.txt`.
- [ ] Confirm baseline unchanged: `git diff --name-only 79a326e HEAD -- ai-slop/`.
- [ ] Confirm before/after capture dimensions and readable mobile layout.
- [ ] Online health, all three demo roles, new customer registration, order intake/edit/delete/status, public lookup, QR scan, reports/CSV/print.
- [ ] Use a new fictional order for Xendit test checkout. Refresh payment, verify Paid without changing laundry state, view owner/staff payment history. Capture redacted response from `/api/payments` while authenticated if required for presentation.
- [ ] Verify public architecture and compare pages in light/dark/mobile, and their links.
- [ ] Save deployment screenshots under `docs/screenshots/deployment/`: `render_deployed.png`, `live_website.png`, `live_dashboard.png`, `live_api_health.png`. Add `live_webhook.png` only after successful delivery.
- [ ] Confirm GitHub contributor identities and actual PRs, instructor access, GitHub About URL and class sign-up Remarks URL.
- [ ] Provide demo credentials privately to panel; check screenshot redaction and secret files before push.

## Webhook follow-up (not blocking README drafting)

Keep token validation enabled. Obtain the complete Test Mode verification token in Xendit and configure `XENDIT_WEBHOOK_TOKEN` on Render; redeploy. The supplied dashboard example used `data.id`, whereas the reconstructed handler in `src/services/payments.js` reads `data.payment_session_id`. The example also represents a SAVE session in IDR, not this application's PAY session in PHP. Check the actual current provider event schema before changing the handler; add a regression test for any supported variant. Do not trust the example amount or mark a record paid based on a webhook alone. An authenticated, provider-verified real test-session event is needed to establish end-to-end behavior. See https://docs.xendit.co/apidocs/webhook-notification-sent-defined-webhook-url-updates-payment-session.

Render's temporary SQLite database can lose records before a delayed callback arrives. Reseeding is not a substitute for durable payment reconciliation. Keep the entire deployment in academic test mode.
