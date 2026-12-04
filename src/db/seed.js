import { openDatabase } from './database.js';
import { seedDemoUsers } from '../services/seedUsers.js';
import { seedDemoOrders } from '../services/orders.js';
import { seedDemoPayments } from '../services/seedPayments.js';

let db;

try {
    try {
        process.loadEnvFile();
    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    }

    const password = process.env.DEMO_PASSWORD;

    if (!password) {
        throw new Error(
            'Set DEMO_PASSWORD before running the seed command.'
        );
    }

    db = await openDatabase();

    const result = await seedDemoUsers(db, password);
        console.log('Demo orders created: ' + await seedDemoOrders(db));
        console.log('Demo payment attempts created: ' + await seedDemoPayments(db));

    console.log('================================');
    console.log(' LaundryTrack Database Seeder');
    console.log('================================');
    console.log('New accounts: ' + result.created);
    console.log('Existing accounts skipped: ' + result.skipped);

    console.table(result.counts);

    console.log('Seeding completed successfully.');

} catch (error) {
    console.error('Seeding failed:', error.message);
    process.exitCode = 1;

} finally {
    if (db) {
        await db.close();
    }
}

