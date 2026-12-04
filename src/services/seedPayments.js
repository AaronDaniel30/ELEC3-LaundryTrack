import { randomBytes } from 'node:crypto';
import { calculatePrice, listRates } from './orders.js';

export async function seedDemoPayments(db) {
    const customers = await db.all(
        "SELECT id FROM users WHERE role='customer' AND email LIKE 'demo.customer%@example.com' ORDER BY email LIMIT 10"
    );

    const staff = await db.get(
        "SELECT id FROM users WHERE role='staff' AND email='demo.staff01@example.com'"
    );

    if (customers.length !== 10 || !staff) {
        throw new Error('Seed demo users first.');
    }

    const rates = await listRates(db);
    let created = 0;

    for (let i = 0; i < 10; i++) {
        const key = 'payment-sample-' + (i + 1);
        const service = rates[i % rates.length];
        const p = calculatePrice(2 + i / 10, service.id, rates);

        await db.run(
            'INSERT INTO orders (claim_code,customer_id,service_id,weight_units,rate,total,created_by,status,demo_key) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(demo_key) DO NOTHING',
            [
                'LT-' + randomBytes(12).toString('hex').toUpperCase(),
                customers[i].id,
                service.id,
                p.weightUnits,
                p.rate,
                p.total,
                staff.id,
                'ready',
                key
            ]
        );

        const order = await db.get(
            'SELECT id,total FROM orders WHERE demo_key=?',
            [key]
        );

        for (const status of ['failed', 'expired']) {
            const reference =
                'LT-DEMO-PAY-' + (i + 1) + '-' +
                status.toUpperCase();

            const result = await db.run(
                'INSERT INTO payments (order_id,reference,amount,status) VALUES (?,?,?,?) ON CONFLICT(reference) DO NOTHING',
                [order.id, reference, order.total, status]
            );

            created += Number(result.changes);
        }
    }

    return created;
}
