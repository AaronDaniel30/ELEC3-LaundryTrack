import {
randomBytes,
scrypt,
timingSafeEqual
} from 'node:crypto';

import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

export function validatePassword(password) {
if (typeof password !== 'string') {
throw new Error('Password must be a string.');
}

if (password.length < 8) {
throw new Error('Password must contain at least 8 characters.');
}

if (password.length > 128) {
throw new Error('Password must not exceed 128 characters.');
}

return true;
}

export async function hashPassword(password) {
validatePassword(password);

const salt = randomBytes(16).toString('hex');

const derivedKey = await scryptAsync(
password,
salt,
64
);

return salt + ':' + derivedKey.toString('hex');
}

export async function verifyPassword(password, storedHash) {
if (
typeof password !== 'string' ||
password.length < 8 ||
password.length > 128 ||
typeof storedHash !== 'string'
) {
return false;
}

if (!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(storedHash)) {
return false;
}

const [salt, hash] = storedHash.split(':');

const storedKey = Buffer.from(hash, 'hex');

const derivedKey = await scryptAsync(
password,
salt,
64
);

return timingSafeEqual(storedKey, derivedKey);
}
