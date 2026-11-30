import { DatabaseSync } from 'node:sqlite';
import {
    parentPort,
    workerData
} from 'node:worker_threads';

import { schema } from './schema.js';

const db = new DatabaseSync(workerData.filename);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec(schema);

parentPort.on('message', message => {
    const {
        id,
        operation,
        sql,
        params = []
    } = message;

    try {
        let result;

        switch (operation) {
            case 'ready':
                result = true;
                break;

            case 'run':
                result = db.prepare(sql).run(...params);
                break;

            case 'get':
                result = db.prepare(sql).get(...params);
                break;

            case 'all':
                result = db.prepare(sql).all(...params);
                break;

            case 'exec':
                db.exec(sql);
                result = true;
                break;

            case 'close':
                db.close();
                result = true;
                break;

            default:
                throw new Error('Invalid database operation.');
        }

        parentPort.postMessage({
            id,
            success: true,
            result
        });

    } catch (error) {
        parentPort.postMessage({
            id,
            success: false,
            error: error.message,
            code: error.code
        });
    }
});

