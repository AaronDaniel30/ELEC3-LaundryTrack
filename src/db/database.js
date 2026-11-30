import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';

export async function openDatabase(
    filename = process.env.DB_PATH ||
        path.resolve('data', 'laundrytrack.sqlite')
) {
    if (filename !== ':memory:') {
        filename = path.resolve(filename);

        await mkdir(path.dirname(filename), {
            recursive: true
        });
    }

    const worker = new Worker(
        new URL('./worker.js', import.meta.url),
        {
            workerData: { filename },
            execArgv: []
        }
    );

    const pending = new Map();

    let nextId = 0;
    let closed = false;
    let workerError = null;

    function fail(error) {
        workerError = error;

        for (const request of pending.values()) {
            request.reject(error);
        }

        pending.clear();
    }

    worker.on('message', message => {
        const request = pending.get(message.id);

        if (!request) return;

        pending.delete(message.id);

        if (message.success) {
            request.resolve(message.result);
        } else {
            const error = new Error(message.error);
            error.code = message.code;
            request.reject(error);
        }
    });

    worker.on('exit', code => {
    if (!closed) {
        fail(new Error('Database worker exited: ' + code));
    }
});

    function request(operation, sql, params = []) {
        return new Promise((resolve, reject) => {
            if (closed || workerError) {
                return reject(
                    workerError ||
                    new Error('Database is closed.')
                );
            }

            const id = ++nextId;

            pending.set(id, { resolve, reject });

            try {
                worker.postMessage({
                    id,
                    operation,
                    sql,
                    params
                });
            } catch (error) {
                pending.delete(id);
                reject(error);
            }
        });
    }

    try {
        await request('ready');
    } catch (error) {
        closed = true;
        await worker.terminate();
        throw error;
    }

    return {
        run: (sql, params = []) =>
            request('run', sql, params),

        get: (sql, params = []) =>
            request('get', sql, params),

        all: (sql, params = []) =>
            request('all', sql, params),

        exec: sql =>
            request('exec', sql),

        async close() {
            if (closed) return;

            try {
                await request('close');
            } finally {
                closed = true;
                await worker.terminate();
            }
        }
    };
}

