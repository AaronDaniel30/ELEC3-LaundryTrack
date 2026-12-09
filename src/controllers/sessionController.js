import { updateProfile, changePassword } from '../services/auth.js';

export function createSessionController(db) {
    return {
        me(req, res) {
            res.status(200).json({
                user: req.user
            });
        },

        async profile(req, res, next) {
            try {
                const user = await updateProfile(db, req.user.id, req.sessionTokenHash, req.body);
                res.json({ message: 'Profile updated successfully.', user });
            } catch (error) { next(error); }
        },

        async password(req, res, next) {
            try {
                await changePassword(db, req.user.id, req.sessionTokenHash, req.body);
                res.clearCookie('laundrytrack_session', {
                    httpOnly: true, secure: process.env.NODE_ENV === 'production',
                    sameSite: 'lax', path: '/'
                });
                res.json({ message: 'Password changed. Please sign in again.' });
            } catch (error) { next(error); }
        },

        async logout(req, res, next) {
            try {
                await db.run(
                    'DELETE FROM sessions WHERE token_hash = ?',
                    [req.sessionTokenHash]
                );

                res.clearCookie(
                    'laundrytrack_session',
                    {
                        httpOnly: true,
                        secure: process.env.NODE_ENV === 'production',
                        sameSite: 'lax',
                        path: '/'
                    }
                );

                res.status(204).end();
            } catch (error) {
                next(error);
            }
        }
    };
}
