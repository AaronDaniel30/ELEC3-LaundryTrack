import { createApp } from './app.js';
import { openDatabase } from './db/database.js';

const PORT = Number(process.env.PORT || 3000);

try {
    const db = await openDatabase();

    const app = createApp(db);

    const server = app.listen(PORT, '0.0.0.0', () => {
        console.log('================================');
        console.log(' LaundryTrack Server');
        console.log('================================');
        console.log('Database: Connected');
        console.log('Running at http://localhost:' + PORT);
        console.log('Health: http://localhost:' + PORT + '/api/health');
        console.log('================================');
    });

    function shutdown() {
        server.close(async () => {
            try {
                await db.close();
            } finally {
                process.exit(0);
            }
        });
    }

    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);

} catch (error) {
    console.error('Server startup failed:', error.message);
    process.exitCode = 1;
}
