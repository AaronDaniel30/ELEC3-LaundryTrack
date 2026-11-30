import { test } from 'node:test';
import assert from 'node:assert/strict';

import { openDatabase } from '../src/db/database.js';
import { seedDemoUsers } from '../src/services/seedUsers.js';
import { verifyPassword } from '../src/services/password.js';

const password = 'DemoPass1234';

test('Seeder creates 20 accounts for each role', async () => {
    const db = await openDatabase(':memory:');

    try {
        const result = await seedDemoUsers(db, password);

        assert.equal(result.created, 60);
        assert.equal(result.skipped, 0);
        assert.equal(result.counts.length, 3);

        for (const row of result.counts) {
            assert.equal(row.total, 20);
        }

        const users = await db.all(
            'SELECT password_hash FROM users ORDER BY id LIMIT 2'
        );

        assert.notEqual(users[0].password_hash, password);

        assert.notEqual(
            users[0].password_hash,
            users[1].password_hash
        );

        assert.equal(
            await verifyPassword(
                password,
                users[0].password_hash
            ),
            true
        );
    } finally {
        await db.close();
    }
});

test('Running the seeder twice does not duplicate accounts', async () => {
    const db = await openDatabase(':memory:');

    try {
        await seedDemoUsers(db, password);

        const result = await seedDemoUsers(db, password);

        assert.equal(result.created, 0);
        assert.equal(result.skipped, 60);

        const count = await db.get(
            'SELECT COUNT(*) AS total FROM users'
        );

        assert.equal(count.total, 60);
    } finally {
        await db.close();
    }
});

test('Seeder rejects passwords below the minimum length', async () => {
    const db = await openDatabase(':memory:');

    try {
        await assert.rejects(
            seedDemoUsers(db, 'a'.repeat(11)),
            /at least 12 characters/
        );

        const count = await db.get(
            'SELECT COUNT(*) AS total FROM users'
        );

        assert.equal(count.total, 0);
    } finally {
        await db.close();
    }
});
