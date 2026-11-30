import { hashSessionToken } from '../services/auth.js';

function accessError(status, message) {
    const error = new Error(message);
    error.status = status;
    error.publicMessage = message;
    return error;
}

export function readSessionToken(req) {
    const cookies = req.headers.cookie || '';

    for (const cookie of cookies.split(';')) {
        const value = cookie.trim();

        if (value.startsWith('laundrytrack_session=')) {
            const token = value.slice(
                'laundrytrack_session='.length
            );

            return /^[a-f0-9]{64}$/.test(token)
                ? token
                : null;
        }
    }

    return null;
}

export function requireAuth(db) {
    return async function (req, res, next) {
        try {
            const token = readSessionToken(req);

            if (!token) {
                throw accessError(
                    401,
                    'Authentication required.'
                );
            }

            const tokenHash = hashSessionToken(token);

            const user = await db.get(
                'SELECT u.id, u.full_name, u.email, u.role, u.is_active FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.is_active = 1',
                [tokenHash, Date.now()]
            );

            if (!user) {
                throw accessError(
                    401,
                    'Invalid or expired session.'
                );
            }

            req.user = user;
            req.sessionTokenHash = tokenHash;

            next();
        } catch (error) {
            next(error);
        }
    };
}

export function requireRole(...allowedRoles) {
    return function (req, res, next) {
        if (!req.user) {
            return next(accessError(
                401,
                'Authentication required.'
            ));
        }

        if (!allowedRoles.includes(req.user.role)) {
            return next(accessError(
                403,
                'Access denied.'
            ));
        }

        next();
    };
}

export function requireJson(req, res, next) {
    if (!req.is('application/json')) {
        return next(accessError(
            400,
            'Content-Type must be application/json.'
        ));
    }

    next();
}
