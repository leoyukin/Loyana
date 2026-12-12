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
let dockerQueue = Promise.resolve();

function withDockerLock(task) {
    const next = dockerQueue.then(task, task);
    dockerQueue = next.catch(() => {});
    return next;
}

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

async function composeUpNeko(password, adminPassword) {
    const args = ['compose', '-f', COMPOSE_FILE, 'up', '-d', '--force-recreate', '--remove-orphans'];
    const opts = {
        env: {
            ...process.env,
            NEKO_USER_PASSWORD: password,
            NEKO_ADMIN_PASSWORD: adminPassword,
        },
    };
    try {
        await run(DOCKER_BIN, args, opts);
    } catch {
        // Recover from stale/conflicting /neko-neko-1 containers left by interrupted compose runs
        await run(DOCKER_BIN, ['compose', '-f', COMPOSE_FILE, 'down', '--remove-orphans']).catch(() => {});
        await run(DOCKER_BIN, ['rm', '-f', 'neko-neko-1']).catch(() => {});
        await run(DOCKER_BIN, args, opts);
    }
}

export async function startNeko(roomId, ownerId) {
    return withDockerLock(async () => {
        const result = acquireLease(roomId, ownerId);
        if (!result.ok) return result;
        if (session) return { ok: true, password: session.password };

        const password = crypto.randomBytes(12).toString('hex');
        const adminPassword = crypto.randomBytes(12).toString('hex');
        try {
            await composeUpNeko(password, adminPassword);
            await waitForPort(NEKO_PORT);
            session = { roomId, password };
            return { ok: true, password };
        } catch (err) {
            releaseLease(roomId);
            throw err;
        }
    });
}

export async function stopNeko(roomId) {
    return withDockerLock(async () => {
        if (!releaseLease(roomId)) return;
        session = null;
        await run(DOCKER_BIN, ['compose', '-f', COMPOSE_FILE, 'down', '--remove-orphans']);
    });
}

export function getNekoSession(roomId) {
    if (session && session.roomId === roomId) {
        return session;
    }
    return null;
}

export async function cleanupNekoOnBoot() {
    return withDockerLock(async () => {
        if (session) return;
        try {
            await run(DOCKER_BIN, ['compose', '-f', COMPOSE_FILE, 'down', '--remove-orphans']);
        } catch {
            //
        }
    });
}