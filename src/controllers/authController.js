import {
    registerUser,
    loginUser,
    SESSION_DURATION
} from '../services/auth.js';

export function createAuthController(db) {
    return {
        async register(req, res, next) {
            try {
                const user = await registerUser(
                    db,
                    req.body
                );

                res.status(201).json({
                    message: 'Account created successfully.',
                    user
                });
            } catch (error) {
                next(error);
            }
        },

        async login(req, res, next) {
            try {
                const result = await loginUser(
                    db,
                    req.body
                );

                res.cookie(
                    'laundrytrack_session',
                    result.token,
                    {
                        httpOnly: true,
                        secure: process.env.NODE_ENV === 'production',
                        sameSite: 'lax',
                        maxAge: SESSION_DURATION,
                        path: '/'
                    }
                );

                res.status(200).json({
                    message: 'Login successful.',
                    user: result.user
                });
            } catch (error) {
                next(error);
            }
        }
    };
}
