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

    const session = await db.run(
        'INSERT INTO sessions (token_hash, user_id, expires_at) SELECT ?, id, ? FROM users WHERE id = ? AND password_hash = ? AND is_active = 1',
        [tokenHash, expiresAt, user.id, user.password_hash]
    );
    if (Number(session.changes) !== 1) {
        throw authError(401, 'Account credentials changed. Please sign in again.');
    }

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


// Account mutations always target the authenticated user, never a body-supplied ID.
const demoEmail = /^demo\.(owner|staff|customer)(0[1-9]|1[0-9]|20)@example\.com$/i;
function accountInput(input, keys) {
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some(key => !keys.includes(key))) {
        throw authError(400, 'Invalid account update fields.');
    }
}
async function verifiedAccount(db, userId, currentPassword) {
    checkPassword(currentPassword);
    const account = await db.get('SELECT * FROM users WHERE id = ? AND is_active = 1', [userId]);
    if (!account || !await verifyPassword(currentPassword, account.password_hash)) {
        throw authError(400, 'Current password is incorrect.');
    }
    return account;
}
const sessionCondition = ' AND EXISTS (SELECT 1 FROM sessions WHERE token_hash = ? AND user_id = users.id AND expires_at > ?)';
export async function updateProfile(db, userId, sessionHash, input) {
    accountInput(input, ['fullName', 'email', 'currentPassword']);
    const { fullName, email, currentPassword } = input;
    if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 100) {
        throw authError(400, 'Full name must contain 2 to 100 characters.');
    }
    const normalized = normalizeEmail(email);
    const account = await verifiedAccount(db, userId, currentPassword);
    // Demo addresses are the seed keys; changing them would recreate seeded accounts.
    if (normalized !== account.email.toLowerCase() && (demoEmail.test(account.email) || demoEmail.test(normalized))) {
        throw authError(400, 'Seeded demo email addresses cannot be changed or assigned. You can still change your name and password.');
    }
    const updated = await db.get(
        'UPDATE OR IGNORE users SET full_name = ?, email = ? WHERE id = ? AND password_hash = ? AND is_active = 1' + sessionCondition + ' RETURNING id, full_name, email, role, is_active',
        [fullName.trim(), normalized, userId, account.password_hash, sessionHash, Date.now()]
    );
    if (!updated) {
        const duplicate = await db.get('SELECT id FROM users WHERE email = ? AND id <> ?', [normalized, userId]);
        if (duplicate) throw authError(409, 'Email is already registered.');
        throw authError(401, 'Account or session changed. Please sign in again.');
    }
    return updated;
}
export async function changePassword(db, userId, sessionHash, input) {
    accountInput(input, ['currentPassword', 'newPassword', 'confirmPassword']);
    const { currentPassword, newPassword, confirmPassword } = input;
    checkPassword(newPassword);
    if (newPassword !== confirmPassword) throw authError(400, 'New passwords do not match.');
    if (currentPassword === newPassword) throw authError(400, 'Choose a different new password.');
    const account = await verifiedAccount(db, userId, currentPassword);
    const passwordHash = await hashPassword(newPassword);
    // The database trigger invalidates all sessions atomically with this update.
    const result = await db.run(
        'UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ? AND is_active = 1' + sessionCondition,
        [passwordHash, userId, account.password_hash, sessionHash, Date.now()]
    );
    if (Number(result.changes) !== 1) throw authError(401, 'Account or session changed. Please sign in again.');
}
