export function createSessionController(db) {
    return {
        me(req, res) {
            res.status(200).json({
                user: req.user
            });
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
