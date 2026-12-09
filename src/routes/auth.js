import { Router } from 'express';

import {
    createAuthController
} from '../controllers/authController.js';

import {
    createSessionController
} from '../controllers/sessionController.js';

import {
    requireAuth,
    requireJson
} from '../middleware/auth.js';

import {
    createAuthRateLimit
} from '../middleware/rateLimit.js';

export function createAuthRouter(db, rateLimitOptions) {
    const router = Router();

    const controller = createAuthController(db);
    const sessions = createSessionController(db);

    const authLimiter = createAuthRateLimit(rateLimitOptions);

    router.use((req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });

    router.post(
        '/register',
        authLimiter,
        requireJson,
        controller.register
    );

    router.post(
        '/login',
        authLimiter,
        requireJson,
        controller.login
    );

    router.get(
        '/me',
        requireAuth(db),
        sessions.me
    );

    router.patch('/profile', requireAuth(db), authLimiter, requireJson, sessions.profile);
    router.patch('/password', requireAuth(db), authLimiter, requireJson, sessions.password);

    router.post(
        '/logout',
        requireJson,
        requireAuth(db),
        sessions.logout
    );

    return router;
}
