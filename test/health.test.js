import {
    test,
    before,
    after
} from 'node:test';

import assert from 'node:assert/strict';
import { once } from 'node:events';
import app from '../src/app.js';

let server;
let baseURL;

before(async () => {
    server = app.listen(0, '127.0.0.1');

    await once(server, 'listening');

    const port = server.address().port;

    baseURL = `http://127.0.0.1:${port}`;
});

after(async () => {
    await new Promise((resolve, reject) => {
        server.close(error => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        });
    });
});

test('Health endpoint returns 200 OK', async () => {
    const response = await fetch(
        `${baseURL}/api/health`
    );

    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.success, true);
    assert.equal(data.system, 'LaundryTrack');
    assert.equal(data.status, 'running');
});

test('Unknown endpoint returns 404', async () => {
    const response = await fetch(
        `${baseURL}/api/invalid`
    );

    const data = await response.json();

    assert.equal(response.status, 404);

    assert.equal(
        data.error,
        'Requested resource not found.'
    );
});

test('Invalid JSON returns 400', async () => {
    const response = await fetch(
        `${baseURL}/api/health`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: '{"invalid":'
        }
    );

    const data = await response.json();

    assert.equal(response.status, 400);
    assert.equal(data.error, 'Invalid request data.');
});