import {
    randomBytes,
    createHash
} from 'node:crypto';

import {
    validatePassword,
    hashPassword,
    verifyPassword
} from './password.js';

export const SESSION_DURATION = 24 * 60 * 60 * 1000;

function authError(status, message) {
    const error = new Error(message);
    error.status = status;
    error.publicMessage = message;
    return error;
}

function normalizeEmail(email) {
    if (typeof email !== 'string') {
        throw authError(400, 'Email is required.');
    }

    const normalized = email.trim().toLowerCase();

    if (
        normalized.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
    ) {
        throw authError(400, 'Invalid email address.');
    }

    return normalized;
}

function checkPassword(password) {
    try {
        validatePassword(password);
    } catch (error) {
        throw authError(400, error.message);
    }
}

export function hashSessionToken(token) {
    return createHash('sha256')
        .update(token)
        .digest('hex');
}

export async function registerUser(db, input = {}) {
    if (!input || typeof input !== 'object') {
        throw authError(400, 'Invalid registration data.');
    }

    const { fullName, email, password, role } = input;

    if (
        typeof fullName !== 'string' ||
        fullName.trim().length < 2 ||
        fullName.trim().length > 100
    ) {
        throw authError(
            400,
            'Full name must contain 2 to 100 characters.'
        );
    }

    if (role !== undefined && role !== 'customer') {
        throw authError(
            400,
            'Public registration is for customers only.'
        );
    }

    const normalizedEmail = normalizeEmail(email);

    checkPassword(password);

    const passwordHash = await hashPassword(password);

    const result = await db.run(
        "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'customer') ON CONFLICT(email) DO NOTHING",
        [
            fullName.trim(),
            normalizedEmail,
            passwordHash
        ]
    );

    if (Number(result.changes) === 0) {
        throw authError(409, 'Email is already registered.');
    }

    return db.get(
        'SELECT id, full_name, email, role, is_active FROM users WHERE email = ?',
        [normalizedEmail]
    );
}

export async function loginUser(db, input = {}) {
    if (!input || typeof input !== 'object') {
        throw authError(400, 'Invalid login data.');
    }

    const { email, password } = input;

    const normalizedEmail = normalizeEmail(email);

    checkPassword(password);

    const user = await db.get(
        'SELECT * FROM users WHERE email = ?',
        [normalizedEmail]
    );

    const dummyHash =
        '0'.repeat(32) + ':' + '0'.repeat(128);

    const validPassword = await verifyPassword(
        password,
        user ? user.password_hash : dummyHash
    );

    if (!user || !validPassword || user.is_active !== 1) {
        throw authError(401, 'Invalid email or password.');
    }

    await db.run(
        'DELETE FROM sessions WHERE expires_at <= ?',
        [Date.now()]
    );

    const token = randomBytes(32).toString('hex');

    const tokenHash = hashSessionToken(token);

    const expiresAt = Date.now() + SESSION_DURATION;

    await db.run(
        'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
        [tokenHash, user.id, expiresAt]
    );

    return {
        token,
        expiresAt,
        user: {
            id: user.id,
            full_name: user.full_name,
            email: user.email,
            role: user.role
        }
    };
}

