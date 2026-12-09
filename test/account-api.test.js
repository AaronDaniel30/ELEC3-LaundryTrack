import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { registerUser } from '../src/services/auth.js';

async function fixture(fn) {
    const db = await openDatabase(':memory:');
    let server;
    try {
        await registerUser(db,{fullName:'Test Person',email:'person@example.com',password:'Example-old-123'});
        server = createApp(db).listen(0,'127.0.0.1');
        await once(server,'listening');
        const base = 'http://127.0.0.1:' + server.address().port;
        const request = (path, method='GET', body, cookie, contentType='application/json') => {
            const headers = {};
            if (cookie) headers.Cookie = cookie;
            if (body !== undefined) headers['Content-Type'] = contentType;
            return fetch(base+'/api/auth'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
        };
        const login = async (email='person@example.com',password='Example-old-123') => {
            const response = await request('/login','POST',{email,password});
            assert.equal(response.status,200);
            return response.headers.get('set-cookie').split(';')[0];
        };
        await fn(request,login);
    } finally {
        if (server) await new Promise(resolve=>server.close(resolve));
        await db.close();
    }
}
const profile = {fullName:'Updated Person',email:'updated@example.com',currentPassword:'Example-old-123'};
const password = {currentPassword:'Example-old-123',newPassword:'Example-new-456',confirmPassword:'Example-new-456'};
test('Account API requires authentication and JSON content type',()=>fixture(async (request,login)=>{
    for (const endpoint of ['/profile','/password']) {
        assert.equal((await request(endpoint,'PATCH',{})).status,401);
    }
    const cookie = await login();
    assert.equal((await request('/profile','PATCH',profile,cookie,'text/plain')).status,400);
}));
test('Account API profile update is saved and cannot modify role',()=>fixture(async (request,login)=>{
    const cookie = await login();
    assert.equal((await request('/profile','PATCH',{...profile,role:'owner'},cookie)).status,400);
    const response = await request('/profile','PATCH',profile,cookie);
    assert.equal(response.status,200); const data = await response.json();
    assert.equal(data.user.role,'customer'); assert.equal(data.user.password_hash,undefined);
    assert.equal(data.user.email,profile.email);
    assert.equal((await (await request('/me','GET',undefined,cookie)).json()).user.full_name,profile.fullName);
}));
test('Account API password change rejects wrong password, clears cookie and revokes sessions',()=>fixture(async (request,login)=>{
    const cookie = await login(), other = await login();
    assert.equal((await request('/password','PATCH',{...password,currentPassword:'wrong-password'},cookie)).status,400);
    const response = await request('/password','PATCH',password,cookie);
    assert.equal(response.status,200); assert.match(response.headers.get('set-cookie'),/laundrytrack_session=;/);
    for (const stale of [cookie,other]) assert.equal((await request('/me','GET',undefined,stale)).status,401);
    assert.equal((await request('/login','POST',{email:'person@example.com',password:password.currentPassword})).status,401);
    assert.ok(await login('person@example.com',password.newPassword));
}));
