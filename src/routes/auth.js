import { Router } from 'express';

import {
    createAuthController
} from '../controllers/authController.js';

export function createAuthRouter(db) {
    const router = Router();
    const controller = createAuthController(db);

    router.use((req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });

    router.post('/register', controller.register);
    router.post('/login', controller.login);

    return router;
}
