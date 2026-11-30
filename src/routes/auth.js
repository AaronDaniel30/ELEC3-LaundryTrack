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

export function createAuthRouter(db) {
    const router = Router();

    const controller = createAuthController(db);
    const sessions = createSessionController(db);

    router.use((req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });

    router.post(
        '/register',
        requireJson,
        controller.register
    );

    router.post(
        '/login',
        requireJson,
        controller.login
    );

    router.get(
        '/me',
        requireAuth(db),
        sessions.me
    );

    router.post(
        '/logout',
        requireJson,
        requireAuth(db),
        sessions.logout
    );

    return router;
}
