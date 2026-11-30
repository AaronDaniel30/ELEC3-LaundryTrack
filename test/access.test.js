import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { hashPassword } from '../src/services/password.js';
import { hashSessionToken } from '../src/services/auth.js';

let db;
let server;
let baseURL;

before(async () => {
    db = await openDatabase(':memory:');

    for (const role of ['owner', 'staff', 'customer']) {
        const passwordHash = await hashPassword('Laundry123');

        await db.run(
            'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)',
            [
                'Test ' + role,
                role + '@example.com',
                passwordHash,
                role
            ]
        );
    }

    server = createApp(db).listen(0, '127.0.0.1');

    await once(server, 'listening');

    baseURL = 'http://127.0.0.1:' +
        server.address().port;
});

after(async () => {
    try {
        if (server) {
            await new Promise((resolve, reject) => {
                server.close(error => {
                    if (error) reject(error);
                    else resolve();
                });
            });
        }
    } finally {
        if (db) await db.close();
    }
});

async function login(role) {
    const response = await fetch(
        baseURL + '/api/auth/login',
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email: role + '@example.com',
                password: 'Laundry123'
            })
        }
    );

    assert.equal(response.status, 200);

    await response.json();

    return response.headers
        .get('set-cookie')
        .split(';')[0];
}

async function request(endpoint, cookie, method = 'GET') {
    const headers = {};

    if (cookie) {
        headers.Cookie = cookie;
    }

    const options = { method, headers };

    if (method === 'POST') {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify({});
    }

    return fetch(baseURL + endpoint, options);
}

test('Session verification rejects unauthenticated users', async () => {
    const response = await request('/api/auth/me');

    assert.equal(response.status, 401);
});

test('Session verification returns the logged-in customer', async () => {
    const cookie = await login('customer');

    const response = await request(
        '/api/auth/me',
        cookie
    );

    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.user.role, 'customer');
    assert.equal(data.user.password_hash, undefined);
});

test('Session verification rejects malformed tokens', async () => {
    const response = await request(
        '/api/auth/me',
        'laundrytrack_session=invalid'
    );

    assert.equal(response.status, 401);
});

test('Session verification rejects expired sessions', async () => {
    const cookie = await login('customer');
    const token = cookie.split('=')[1];

    await db.run(
        'UPDATE sessions SET expires_at = ? WHERE token_hash = ?',
        [Date.now() - 1000, hashSessionToken(token)]
    );

    const response = await request(
        '/api/auth/me',
        cookie
    );

    assert.equal(response.status, 401);
});

test('Session verification rejects inactive accounts', async () => {
    const cookie = await login('customer');

    await db.run(
        'UPDATE users SET is_active = 0 WHERE role = ?',
        ['customer']
    );

    try {
        const response = await request(
            '/api/auth/me',
            cookie
        );

        assert.equal(response.status, 401);
    } finally {
        await db.run(
            'UPDATE users SET is_active = 1 WHERE role = ?',
            ['customer']
        );
    }
});

test('Owner can view all users without password hashes', async () => {
    const cookie = await login('owner');

    const response = await request(
        '/api/users',
        cookie
    );

    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.count, 3);

    for (const user of data.users) {
        assert.equal(user.password_hash, undefined);
    }
});

test('Staff cannot view all users', async () => {
    const cookie = await login('staff');

    const response = await request(
        '/api/users',
        cookie
    );

    assert.equal(response.status, 403);
});

test('Staff can view the customer list', async () => {
    const cookie = await login('staff');

    const response = await request(
        '/api/users/customers',
        cookie
    );

    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.count, 1);
    assert.equal(data.customers[0].role, 'customer');
});

test('Customer cannot access user management', async () => {
    const cookie = await login('customer');

    for (const endpoint of [
        '/api/users',
        '/api/users/customers'
    ]) {
        const response = await request(endpoint, cookie);

        assert.equal(response.status, 403);
    }
});

test('Owner can view the customer list', async () => {
    const cookie = await login('owner');

    const response = await request(
        '/api/users/customers',
        cookie
    );

    assert.equal(response.status, 200);
});

test('Logout invalidates the existing session', async () => {
    const cookie = await login('customer');
    const token = cookie.split('=')[1];

    const logout = await request(
        '/api/auth/logout',
        cookie,
        'POST'
    );

    assert.equal(logout.status, 204);

    const session = await db.get(
        'SELECT * FROM sessions WHERE token_hash = ?',
        [hashSessionToken(token)]
    );

    assert.equal(session, undefined);

    const response = await request(
        '/api/auth/me',
        cookie
    );

    assert.equal(response.status, 401);
});

test('User management requires authentication', async () => {
    const response = await request('/api/users');

    assert.equal(response.status, 401);
});

test('Authentication POST routes require JSON', async () => {
    const response = await fetch(
        baseURL + '/api/auth/login',
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: 'email=customer@example.com&password=Laundry123'
        }
    );

    assert.equal(response.status, 400);
});
