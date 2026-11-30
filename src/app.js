import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import healthRoutes from './routes/health.js';

import {
    requestLogger
} from './middleware/logger.js';

import {
    notFound,
    errorHandler
} from './middleware/errorHandler.js';

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Middleware
app.use(helmet());
app.use(requestLogger);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Frontend files
app.use(
    express.static(
        path.join(__dirname, '../public')
    )
);

// REST API routes
app.use('/api/health', healthRoutes);

// Error handling
app.use(notFound);
app.use(errorHandler);

export default app;