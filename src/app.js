import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createReportRouter } from './routes/reports.js';
import { createPaymentRouter } from './routes/payments.js';
import healthRoutes from './routes/health.js';
import { createOrderRouter, createRateRouter } from './routes/orders.js';

import {
    createAuthRouter
} from './routes/auth.js';

import {
    createUserRouter
} from './routes/users.js';

import {
    requestLogger
} from './middleware/logger.js';

import {
    notFound,
    errorHandler
} from './middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp(db = null, options = {}) {
    const app = express();

    app.use(helmet());
    app.use(requestLogger);

    app.use(express.json({
        limit: '32kb'
    }));

    app.use(express.urlencoded({
        extended: false,
        limit: '32kb'
    }));

    app.use(
        express.static(
            path.join(__dirname, '../public')
        )
    );

    app.use('/api/health', healthRoutes);

    if (db) {
        app.use('/api/auth', createAuthRouter(db, options.authRateLimit));
        app.use('/api/users', createUserRouter(db));
        app.use('/api/orders', createOrderRouter(db));
        app.use('/api/services', createRateRouter(db));
        app.use('/api/payments', createPaymentRouter(db, options.payments));
        app.use('/api/reports', createReportRouter(db));
    }

    app.use(notFound);
    app.use(errorHandler);

    return app;
}

export default createApp();

