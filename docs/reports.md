# Reports and analytics

Owner: daily simulated sales, received order value, service popularity, payment attempts by current status, unclaimed laundry. Staff: unclaimed laundry only. Customers cannot use reports.

All amounts are integer centavos in SQLite. Sales includes only `paid` payments using `paid_at` (the time the application verified payment), never order totals or pending attempts. Bookings count orders by `created_at`, regardless of payment. All revenue is simulated test-mode revenue. Date filters use Asia/Manila, inclusive dates, maximum 31 days. Unclaimed is a current snapshot of received, washing and ready orders; claimed orders are excluded. CSV dates for unclaimed rows are explicitly UTC. Printed reports use the browser print dialog. Reports do not modify the database. Independent queries may reflect slightly different moments if concurrent writes occur.

| GET endpoint | Access |
| --- | --- |
| `/api/reports/sales?from=YYYY-MM-DD&to=YYYY-MM-DD` | Owner |
| `/api/reports/sales.csv?from=YYYY-MM-DD&to=YYYY-MM-DD` | Owner |
| `/api/reports/unclaimed` | Owner, staff |
| `/api/reports/unclaimed.csv` | Owner, staff |

Dates default to today in Manila; invalid dates return 400, unauthenticated requests 401, forbidden roles 403. CSV exports escape cells and neutralize formula prefixes. Reports contain customer names for operational use; do not publish real customer data. No external API is required for report reads. If no verified payments exist, sales correctly display zero.
