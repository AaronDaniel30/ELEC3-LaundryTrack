import { once } from 'node:events';

import { createApp } from './app.js';
import { openDatabase } from './db/database.js';
import { seedDemoUsers } from './services/seedUsers.js';
import { seedDemoOrders } from './services/orders.js';
import { seedDemoPayments } from './services/seedPayments.js';

let db;

try {
    try {
        process.loadEnvFile();
    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    }

    const PORT = Number(process.env.PORT || 3000);

    db = await openDatabase();

    if (process.env.DEMO_SEED === 'true') {
        const result = await seedDemoUsers(
            db,
            process.env.DEMO_PASSWORD
        );
        console.log('Demo orders created: ' + await seedDemoOrders(db));
        console.log('Demo payment attempts created: ' + await seedDemoPayments(db));

        console.log(
            'Demo accounts created: ' + result.created
        );

        console.log(
            'Demo accounts skipped: ' + result.skipped
        );
    }

    const app = createApp(db);

    const server = app.listen(PORT, '0.0.0.0');

    await once(server, 'listening');

    console.log('================================');
    console.log(' LaundryTrack Server');
    console.log('================================');
    console.log('Database: Connected');
    console.log('Running at http://localhost:' + PORT);
    console.log('Health: http://localhost:' + PORT + '/api/health');
    console.log('================================');

    let stopping = false;

    function shutdown() {
        if (stopping) return;

        stopping = true;

        server.close(async error => {
            try {
                if (error) throw error;
            } catch (error) {
                console.error(error.message);
                process.exitCode = 1;
            } finally {
                try {
                    await db.close();
                } catch (error) {
                    console.error(error.message);
                    process.exitCode = 1;
                }
            }
        });
    }

    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);

} catch (error) {
    console.error('Server startup failed:', error.message);

    process.exitCode = 1;

    if (db) {
        await db.close();
    }
}

