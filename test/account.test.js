import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/db/database.js';
import { registerUser, loginUser, hashSessionToken, updateProfile, changePassword } from '../src/services/auth.js';
import { hashPassword, verifyPassword } from '../src/services/password.js';
import { createSessionController } from '../src/controllers/sessionController.js';

const original = 'Example-old-123';
const replacement = 'Example-new-456';
async function fixture(fn, role = 'customer', address = 'person@example.com') {
    const db = await openDatabase(':memory:');
    try {
        const account = await registerUser(db, {fullName:'Test Person', email:address, password:original});
        await db.run('UPDATE users SET role = ? WHERE id = ?', [role, account.id]);
        const login = await loginUser(db, {email:address,password:original});
        await fn(db, account.id, hashSessionToken(login.token), address);
    } finally { await db.close(); }
}
const profile = {fullName:'Updated Person', email:'updated@example.com', currentPassword:original};
const password = {currentPassword:original,newPassword:replacement,confirmPassword:replacement};
for (const role of ['owner','staff','customer']) {
    test(`${role} can update own profile without changing role or ID`, () => fixture(async (db,id,session,address) => {
        const updated = await updateProfile(db,id,session,{...profile,email:' UPDATED@example.com '});
        assert.equal(updated.id,id); assert.equal(updated.role,role); assert.equal(updated.full_name,'Updated Person');
        assert.equal(updated.email,'updated@example.com'); assert.equal(updated.password_hash,undefined);
        assert.equal((await loginUser(db,{email:updated.email,password:original})).user.id,id);
        await assert.rejects(loginUser(db,{email:address,password:original}),{status:401});
    },role));
}
test('Profile rejects duplicate email and wrong current password', () => fixture(async (db,id,session) => {
    await registerUser(db,{fullName:'Other Person',email:profile.email,password:original});
    await assert.rejects(updateProfile(db,id,session,profile),{status:409});
    await assert.rejects(updateProfile(db,id,session,{...profile,currentPassword:'incorrect-password'}),{status:400});
    assert.equal((await db.get('SELECT full_name FROM users WHERE id = ?',[id])).full_name,'Test Person');
}));
test('Profile rejects role, account ID, malformed name and email', () => fixture(async (db,id,session) => {
    for (const data of [{...profile,role:'owner'},{...profile,id:2},{...profile,fullName:' '},{...profile,email:'invalid'},null]) {
        await assert.rejects(updateProfile(db,id,session,data),{status:400});
    }
}));
test('Demo accounts can change name but cannot change seed email', () => fixture(async (db,id,session,address) => {
    await assert.rejects(updateProfile(db,id,session,profile),{status:400});
    const updated = await updateProfile(db,id,session,{...profile,email:address});
    assert.equal(updated.full_name,profile.fullName); assert.equal(updated.email,address);
},'owner','demo.owner01@example.com'));
test('Account updates require a live session belonging to the account', () => fixture(async (db,id,session) => {
    await assert.rejects(updateProfile(db,id,'0'.repeat(64),profile),{status:401});
    await db.run('UPDATE sessions SET expires_at = ? WHERE token_hash = ?',[Date.now()-1000,session]);
    await assert.rejects(changePassword(db,id,session,password),{status:401});
    assert.equal(await verifyPassword(original,(await db.get('SELECT password_hash FROM users WHERE id = ?',[id])).password_hash),true);
}));
for (const role of ['owner','staff','customer']) {
    test(`${role} password change hashes password and revokes all own sessions`, () => fixture(async (db,id,session,address) => {
        const extra = await loginUser(db,{email:address,password:original});
        const other = await registerUser(db,{fullName:'Other Person',email:'other@example.com',password:original});
        const otherLogin = await loginUser(db,{email:other.email,password:original});
        const before = await db.get('SELECT password_hash FROM users WHERE id = ?',[id]);
        await changePassword(db,id,session,password);
        const after = await db.get('SELECT password_hash FROM users WHERE id = ?',[id]);
        assert.notEqual(before.password_hash,after.password_hash);
        assert.equal(await verifyPassword(replacement,after.password_hash),true);
        assert.equal(await db.get('SELECT token_hash FROM sessions WHERE token_hash = ?',[session]),undefined);
        assert.equal(await db.get('SELECT token_hash FROM sessions WHERE token_hash = ?',[hashSessionToken(extra.token)]),undefined);
        assert.ok(await db.get('SELECT token_hash FROM sessions WHERE token_hash = ?',[hashSessionToken(otherLogin.token)]));
        await assert.rejects(loginUser(db,{email:address,password:original}),{status:401});
        assert.equal((await loginUser(db,{email:address,password:replacement})).user.id,id);
    },role));
}
test('Password change rejects incorrect, weak, unchanged and mismatched passwords', () => fixture(async (db,id,session) => {
    for (const data of [{...password,currentPassword:'incorrect-password'},{...password,newPassword:'short',confirmPassword:'short'},{...password,newPassword:original,confirmPassword:original},{...password,confirmPassword:'different123'},{...password,id:2}]) {
        await assert.rejects(changePassword(db,id,session,data),{status:400});
    }
    assert.ok(await db.get('SELECT token_hash FROM sessions WHERE token_hash = ?',[session]));
}));
test('Concurrent password changes allow only one successful update', () => fixture(async (db,id,session) => {
    const outcomes = await Promise.allSettled([changePassword(db,id,session,password),changePassword(db,id,session,{...password,newPassword:'Other-new-789',confirmPassword:'Other-new-789'})]);
    assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(outcomes.filter(x=>x.status==='rejected').length,1);
}));
test('Account controller returns safe profile and clears cookie after password change', () => fixture(async (db,id,session) => {
    const controller = createSessionController(db);
    let result, cleared;
    const res = {json(value){result=value;return this;},clearCookie(name){cleared=name;return this;}};
    await controller.profile({user:{id},sessionTokenHash:session,body:profile},res,error=>{throw error;});
    assert.equal(result.user.email,profile.email); assert.equal(result.user.password_hash,undefined);
    await controller.password({user:{id},sessionTokenHash:session,body:password},res,error=>{throw error;});
    assert.equal(cleared,'laundrytrack_session'); assert.match(result.message,/sign in again/i);
}));
