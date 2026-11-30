import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/db/database.js';

test('Database creates the users table', async () => {
    const db = await openDatabase(':memory:');

    try {
        const table = await db.get(
            'SELECT name FROM sqlite_master WHERE type = ? AND name = ?',
            ['table', 'users']
        );

        assert.equal(table.name, 'users');
    } finally {
        await db.close();
    }
});

test('Database accepts a valid customer record', async () => {
    const db = await openDatabase(':memory:');

    try {
        await db.run(
            'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)',
            [
                'Sample Customer',
                'customer@example.com',
                'test-hash-placeholder',
                'customer'
            ]
        );

        const user = await db.get(
            'SELECT * FROM users WHERE email = ?',
            ['customer@example.com']
        );

        assert.equal(user.full_name, 'Sample Customer');
        assert.equal(user.role, 'customer');
        assert.equal(user.is_active, 1);
    } finally {
        await db.close();
    }
});

test('Database rejects duplicate email addresses', async () => {
    const db = await openDatabase(':memory:');

    const sql = 'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)';

    const values = [
        'Sample Customer',
        'duplicate@example.com',
        'test-hash-placeholder',
        'customer'
    ];

    try {
        await db.run(sql, values);

        await assert.rejects(
            db.run(sql, values),
            /UNIQUE constraint failed/
        );
    } finally {
        await db.close();
    }
});

test('Database rejects an invalid user role', async () => {
    const db = await openDatabase(':memory:');

    try {
        await assert.rejects(
            db.run(
                'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)',
                [
                    'Invalid User',
                    'invalid@example.com',
                    'test-hash-placeholder',
                    'superuser'
                ]
            ),
            /CHECK constraint failed/
        );
    } finally {
        await db.close();
    }
});
