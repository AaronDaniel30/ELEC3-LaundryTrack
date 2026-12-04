# Xendit GCash test payments

Academic test mode only. Never use a live key. A checkout request takes the order's saved amount (integer centavos) and creates a Xendit Payment Session with automatic capture, PHP, and GCASH as the allowed channel. A successful browser redirect is not proof of payment. The backend retrieves the session and checks ID, reference, amount, currency, mode and session type before recording a paid status.

## Configuration
- `XENDIT_SECRET_KEY`: secret development API key, already configured locally. Never commit it.
- `XENDIT_WEBHOOK_TOKEN`: secret webhook verification token from Xendit Dashboard Settings > Webhooks. Optional for local manual status refresh; required for the webhook route.
- After deploying on HTTPS, set the Payment Session Completed and Expired webhook URLs to `https://YOUR-DEPLOYED-HOST/api/payments/webhook`. Configure the callback token as a hosting environment variable. Test delivery and verify a fresh integrated checkout end to end. The handler validates `x-callback-token` and retrieves the session independently. Unknown unrelated events are acknowledged without recording payments.

## Local workflow
1. Create a new order for a fictional customer using the owner or staff account. Sign in as that customer.
2. My orders or My payments > Pay with GCash. Complete simulated checkout; do not enter real credentials or use live payment.
3. Return to http://localhost:3000, open My payments and click Refresh payment. Check that the order is Paid while laundry status stays unchanged. Verify owner/staff payment history and that another customer cannot see the transaction.
4. A pending session is reused. A provider-confirmed expired/canceled session can be replaced. If session creation fails ambiguously (e.g. connection lost), the payment is locked in Needs review to avoid duplicate payments. Do not delete the record or create another payment for that order; reconcile with the Xendit dashboard and a verified provider notification. There is no manual override or refund interface in this academic version.
5. Orders with any payment history cannot be edited or deleted, preserving transaction history and customer ownership. Claimed orders cannot start new payments. Laundry status remains independent.

## REST endpoints
| Method | Path | Access |
|---|---|---|
| GET | /api/payments | Signed-in user, customer own only |
| GET | /api/payments/orders/:id | Authorized order access |
| POST | /api/payments/orders/:id/checkout | Customer owning the order, JSON `{}` |
| POST | /api/payments/orders/:id/refresh | Authorized order access, JSON `{}` |
| POST | /api/payments/webhook | Xendit callback token, JSON payload |

Local status values: creating, pending, review, paid, expired, failed; unpaid means no payment attempt. Failed/canceled indicates a provider-confirmed canceled session, not an individual unsuccessful attempt while the session remains active. Paid timestamp records local verification time (UTC). No fake successful payment records are seeded. The standalone test payment made before this module is not linked to an order. Free Render ephemeral SQLite is not suitable for real payment processing or durable reconciliation; this project must stay in test mode.

Official references: https://docs.xendit.co/apidocs/create-session ; https://docs.xendit.co/apidocs/get-session ; https://docs.xendit.co/docs/payment-sessions-overview/ ; https://docs.xendit.co/docs/handling-webhooks .
