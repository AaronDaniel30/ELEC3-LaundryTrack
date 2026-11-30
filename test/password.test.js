import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
validatePassword,
hashPassword,
verifyPassword
} from '../src/services/password.js';

test('Password validation accepts a valid password', () => {
assert.equal(validatePassword('Laundry123'), true);
});

test('Password validation rejects invalid passwords', () => {
assert.throws(
() => validatePassword('abc'),
/at least 8 characters/
);

assert.throws(
() => validatePassword(12345678),
/must be a string/
);

assert.throws(
() => validatePassword('a'.repeat(129)),
/must not exceed/
);
});

test('Password validation accepts boundary lengths', () => {
assert.equal(validatePassword('a'.repeat(8)), true);
assert.equal(validatePassword('a'.repeat(128)), true);
});

test('Password hashing does not store plaintext', async () => {
const password = 'Laundry123';
const hash = await hashPassword(password);

assert.notEqual(hash, password);

assert.match(
hash,
/^[a-f0-9]{32}:[a-f0-9]{128}$/
);
});

test('Password hashing uses unique random salts', async () => {
const first = await hashPassword('Laundry123');
const second = await hashPassword('Laundry123');

assert.notEqual(first, second);
});

test('Password hashing rejects invalid passwords', async () => {
await assert.rejects(
hashPassword('abc'),
/at least 8 characters/
);
});

test('Password verification accepts the correct password', async () => {
const hash = await hashPassword('Laundry123');

assert.equal(
await verifyPassword('Laundry123', hash),
true
);
});

test('Password verification rejects an incorrect password', async () => {
const hash = await hashPassword('Laundry123');

assert.equal(
await verifyPassword('Wrong1234', hash),
false
);
});

test('Password verification rejects malformed hashes', async () => {
assert.equal(
await verifyPassword('Laundry123', 'invalid-hash'),
false
);
});

test('Password hashing and verification support boundary lengths', async () => {
for (const password of ['a'.repeat(8), 'a'.repeat(128)]) {
const hash = await hashPassword(password);

assert.equal(
await verifyPassword(password, hash),
true
);
}
});
