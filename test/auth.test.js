import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { hashSessionToken } from '../src/services/auth.js';

let db;
let server;
let baseURL;

before(async () => {
    db = await openDatabase(':memory:');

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

async function post(endpoint, body) {
    const response = await fetch(
        baseURL + endpoint,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        }
    );

    return {
        response,
        data: await response.json()
    };
}

async function register(email) {
    const result = await post('/api/auth/register', {
        fullName: 'Sample Customer',
        email,
        password: 'Laundry123'
    });

    assert.equal(result.response.status, 201);

    return result;
}

test('Registration creates a customer account', async () => {
    const { response, data } = await register(
        'register@example.com'
    );

    assert.equal(response.status, 201);
    assert.equal(data.user.role, 'customer');
    assert.equal(data.user.email, 'register@example.com');
    assert.equal(data.user.password_hash, undefined);

    const stored = await db.get(
        'SELECT * FROM users WHERE email = ?',
        ['register@example.com']
    );

    assert.notEqual(
        stored.password_hash,
        'Laundry123'
    );
});

test('Registration rejects duplicate emails', async () => {
    await register('duplicate@example.com');

    const { response, data } = await post(
        '/api/auth/register',
        {
            fullName: 'Duplicate Customer',
            email: 'DUPLICATE@example.com',
            password: 'Laundry123'
        }
    );

    assert.equal(response.status, 409);
    assert.equal(data.error, 'Email is already registered.');
});

test('Registration rejects invalid data', async () => {
    const { response, data } = await post(
        '/api/auth/register',
        {
            fullName: '',
            email: 'invalid-email',
            password: 'abc'
        }
    );

    assert.equal(response.status, 400);
    assert.ok(data.error);
});

test('Registration prevents owner privilege escalation', async () => {
    const { response } = await post(
        '/api/auth/register',
        {
            fullName: 'Invalid Owner',
            email: 'owner@example.com',
            password: 'Laundry123',
            role: 'owner'
        }
    );

    assert.equal(response.status, 400);
});

test('Registration accepts minimum valid lengths', async () => {
    const { response, data } = await post(
        '/api/auth/register',
        {
            fullName: 'AB',
            email: 'boundary@example.com',
            password: '12345678'
        }
    );

    assert.equal(response.status, 201);
    assert.equal(data.user.full_name, 'AB');
});

test('Login succeeds and creates a protected session', async () => {
    await register('login@example.com');

    const { response, data } = await post(
        '/api/auth/login',
        {
            email: 'login@example.com',
            password: 'Laundry123'
        }
    );

    assert.equal(response.status, 200);
    assert.equal(data.user.role, 'customer');
    assert.equal(data.user.password_hash, undefined);
    assert.equal(data.token, undefined);

    const cookie = response.headers.get('set-cookie');

    assert.ok(cookie);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);

    const token = cookie.split(';')[0].split('=')[1];

    const session = await db.get(
        'SELECT * FROM sessions WHERE token_hash = ?',
        [hashSessionToken(token)]
    );

    assert.ok(session);
    assert.notEqual(session.token_hash, token);
    assert.ok(session.expires_at > Date.now());
});

test('Login rejects incorrect passwords', async () => {
    await register('wrong@example.com');

    const { response, data } = await post(
        '/api/auth/login',
        {
            email: 'wrong@example.com',
            password: 'WrongPassword123'
        }
    );

    assert.equal(response.status, 401);
    assert.equal(data.error, 'Invalid email or password.');
});

test('Login rejects nonexistent accounts', async () => {
    const { response } = await post(
        '/api/auth/login',
        {
            email: 'missing@example.com',
            password: 'Laundry123'
        }
    );

    assert.equal(response.status, 401);
});

test('Login rejects inactive accounts', async () => {
    await register('inactive@example.com');

    await db.run(
        'UPDATE users SET is_active = 0 WHERE email = ?',
        ['inactive@example.com']
    );

    const { response } = await post(
        '/api/auth/login',
        {
            email: 'inactive@example.com',
            password: 'Laundry123'
        }
    );

    assert.equal(response.status, 401);
});

test('Login rejects malformed input', async () => {
    const { response } = await post(
        '/api/auth/login',
        {
            email: 'invalid',
            password: ''
        }
    );

    assert.equal(response.status, 400);
});
