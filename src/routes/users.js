import { Router } from 'express';

import {
    requireAuth,
    requireRole
} from '../middleware/auth.js';

import {
    createUserController
} from '../controllers/userController.js';

export function createUserRouter(db) {
    const router = Router();
    const controller = createUserController(db);

    router.use((req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });

    router.use(requireAuth(db));

    router.get(
        '/',
        requireRole('owner'),
        controller.listUsers
    );

    router.get(
        '/customers',
        requireRole('owner', 'staff'),
        controller.listCustomers
    );

    return router;
}
