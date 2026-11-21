import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import crypto from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquireLease, releaseLease } from './neko.lease.js';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const COMPOSE_FILE = path.resolve(here, '../../../neko/docker-compose.yml');
const NEKO_PORT = 8080;
const DOCKER_BIN = process.env.DOCKER_BIN || 'docker';

let session = null;

function waitForPort(port, timeoutMs = 30000) {
    const deadline = Date.now() + timeoutMs;
    return new Promise((resolve, reject) => {
        function attempt() {
            const sock = net.connect(port, '127.0.0.1');
            sock.once('connect', () => { sock.destroy(); resolve(); });
            sock.once('error', () => {
                sock.destroy();
                if (Date.now() > deadline) reject(new Error('Neko did not start in time'));
                else setTimeout(attempt, 1000);
            });
        }
        attempt();
    });
}

export async function startNeko(roomId, ownerId) {
    const result = acquireLease(roomId, ownerId);
    if (!result.ok) return result;
    if (session) return { ok: true, password: session.password };

    const password = crypto.randomBytes(12).toString('hex');
    const adminPassword = crypto.randomBytes(12).toString('hex');
    try {
        await run('DOCKER_BIN', ['compose', '-f', COMPOSE_FILE, 'up', '-d'], {
            env: {
                ...process.env,
                NEKO_USER_PASSWORD: password,
                NEKO_ADMIN_PASSWORD: adminPassword,
            },
        });
        await waitForPort(NEKO_PORT);
        session = { roomId, password };
        return { ok: true, password };
    } catch (err) {
        releaseLease(roomId);
        throw err;
    }
}

export async function stopNeko(roomId) {
    if (!releaseLease(roomId)) return;
    session = null;
    await run('DOCKER_BIN', ['compose', '-f', COMPOSE_FILE, 'down']);
}

export function getNekoSession(roomId) {
    if (session && session.roomId === roomId) {
        return session;
    }
    return null;
}
export async function cleanupNekoOnBoot() {
    try {
        await run('DOCKER_BIN', ['compose', '-f', COMPOSE_FILE, 'down']);
    } catch {
        // 
    }
}