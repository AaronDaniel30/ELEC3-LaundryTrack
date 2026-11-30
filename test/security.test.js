import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { hashPassword } from '../src/services/password.js';
import { loginUser } from '../src/services/auth.js';
import { createAuthRateLimit } from '../src/middleware/rateLimit.js';

function simulateRequest(limiter, ip) {
    const result = {
        allowed: false,
        status: 200,
        headers: {}
    };

    const req = {
        ip,
        socket: {}
    };

    const res = {
        set(name, value) {
            result.headers[name] = value;
            return this;
        },

        status(code) {
            result.status = code;
            return this;
        },

        json(body) {
            result.body = body;
            return this;
        }
    };

    limiter(req, res, () => {
        result.allowed = true;
    });

    return result;
}

test('Rate limiter accepts requests within the limit', () => {
    const limiter = createAuthRateLimit({
        max: 2
    });

    assert.equal(
        simulateRequest(limiter, '127.0.0.1').allowed,
        true
    );

    assert.equal(
        simulateRequest(limiter, '127.0.0.1').allowed,
        true
    );
});

test('Rate limiter rejects requests exceeding the limit', () => {
    const limiter = createAuthRateLimit({
        max: 2
    });

    simulateRequest(limiter, '127.0.0.1');
    simulateRequest(limiter, '127.0.0.1');

    const result = simulateRequest(
        limiter,
        '127.0.0.1'
    );

    assert.equal(result.status, 429);
    assert.equal(result.allowed, false);
    assert.ok(result.headers['Retry-After']);
});

test('Rate limiter resets after the time window', () => {
    let time = 0;

    const limiter = createAuthRateLimit({
        max: 1,
        windowMs: 1000,
        now: () => time
    });

    simulateRequest(limiter, '127.0.0.1');

    time = 999;

    assert.equal(
        simulateRequest(limiter, '127.0.0.1').status,
        429
    );

    time = 1000;

    assert.equal(
        simulateRequest(limiter, '127.0.0.1').allowed,
        true
    );
});

test('Rate limiter tracks different IP addresses separately', () => {
    const limiter = createAuthRateLimit({
        max: 1
    });

    simulateRequest(limiter, '192.0.2.1');

    assert.equal(
        simulateRequest(limiter, '192.0.2.2').allowed,
        true
    );
});

test('Authentication API returns 429 after excessive requests', async () => {
    const db = await openDatabase(':memory:');

    let server;

    try {
        const app = createApp(db, {
            authRateLimit: {
                max: 2
            }
        });

        server = app.listen(0, '127.0.0.1');

        await once(server, 'listening');

        const url =
            'http://127.0.0.1:' +
            server.address().port +
            '/api/auth/login';

        const statuses = [];

        for (let i = 0; i < 3; i++) {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({})
            });

            statuses.push(response.status);

            await response.json();
        }

        assert.deepEqual(
            statuses,
            [400, 400, 429]
        );

    } finally {
        try {
            if (server) {
                await new Promise(resolve => {
                    server.close(resolve);
                });
            }
        } finally {
            await db.close();
        }
    }
});

test('Successful login removes expired sessions', async () => {
    const db = await openDatabase(':memory:');

    try {
        const hash = await hashPassword('Laundry123');

        const result = await db.run(
            'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)',
            [
                'Test Customer',
                'cleanup@example.com',
                hash,
                'customer'
            ]
        );

        await db.run(
            'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
            [
                'expired-test-token',
                result.lastInsertRowid,
                Date.now() - 1000
            ]
        );

        await loginUser(db, {
            email: 'cleanup@example.com',
            password: 'Laundry123'
        });

        const expired = await db.get(
            'SELECT * FROM sessions WHERE token_hash = ?',
            ['expired-test-token']
        );

        assert.equal(expired, undefined);

        const count = await db.get(
            'SELECT COUNT(*) AS total FROM sessions'
        );

        assert.equal(count.total, 1);

    } finally {
        await db.close();
    }
});
