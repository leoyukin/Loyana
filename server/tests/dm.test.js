import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import db from '../src/db/index.js';
import {
    createDirectMessage,
    getDirectMessages,
    getUnreadCounts,
    softDeleteDirectMessage,
} from '../src/services/dm.service.js';

const uploadDir = path.resolve('uploads');
const createdFiles = [];

async function makeDummyUpload(name) {
    await fs.mkdir(uploadDir, { recursive: true });
    const fullPath = path.join(uploadDir, name);
    await fs.writeFile(fullPath, 'dummy-dm-image-bytes');
    createdFiles.push(fullPath);
    return fullPath;
}

async function fileExists(fileUrl) {
    const fullPath = path.join(uploadDir, path.basename(fileUrl));
    try {
        await fs.access(fullPath);
        return true;
    } catch {
        return false;
    }
}

describe('Direct Messages — Friendship Bouncers, Unread Badges, Uploads & Soft-Delete', () => {
    let friendA;
    let friendB;
    let stranger;
    const agentA = request.agent(app);
    const agentB = request.agent(app);
    const strangerAgent = request.agent(app);

    beforeAll(async () => {
        await db.migrate.latest();
        await db.seed.run();

        const regA = await agentA.post('/api/auth/register').send({
            email: 'dma@test.com',
            username: 'dm_alice',
            password: 'password123',
            inviteCode: 'LOYANA-FRIEND-01',
        });
        expect(regA.status).toBe(201);
        friendA = regA.body.user;

        const adminAgent = request.agent(app);
        await adminAgent.post('/api/auth/login').send({
            email: process.env.ADMIN_EMAIL || 'admin@loyana.local',
            password: process.env.ADMIN_PASSWORD || 'changeme123',
        });

        const invRes = await adminAgent.post('/api/admin/invites').send({ maxUses: 5 });
        const invCode = invRes.body.invite.code;

        const regB = await agentB.post('/api/auth/register').send({
            email: 'dmb@test.com',
            username: 'dm_bob',
            password: 'password123',
            inviteCode: invCode,
        });
        expect(regB.status).toBe(201);
        friendB = regB.body.user;

        const regC = await strangerAgent.post('/api/auth/register').send({
            email: 'stranger@test.com',
            username: 'dm_stranger',
            password: 'password123',
            inviteCode: invCode,
        });
        expect(regC.status).toBe(201);
        stranger = regC.body.user;

        // Become accepted friends between A and B
        const sendReq = await agentA.post('/api/friends/request').send({ username: 'dm_bob' });
        expect(sendReq.status).toBe(201);
        const reqList = await agentB.get('/api/friends/requests');
        const incoming = reqList.body.requests.find((r) => r.username === 'dm_alice');
        const acceptRes = await agentB.post(`/api/friends/requests/${incoming.requestId}/accept`);
        expect(acceptRes.status).toBe(200);
    });

    afterAll(async () => {
        for (const fullPath of createdFiles) {
            try {
                await fs.unlink(fullPath);
            } catch {
                // already unlinked during test
            }
        }
        await db.destroy();
    });

    it('blocks unauthenticated requests, self-DMs, and non-friends while cleaning rejected uploads', async () => {
        const unauthRes = await request(app).get('/api/dms/unread');
        expect(unauthRes.status).toBe(401);

        await expect(
            createDirectMessage(friendA.id, friendA.id, { content: 'talking to myself' })
        ).rejects.toMatchObject({ status: 400 });

        const blockedList = await strangerAgent.get(`/api/dms/${friendA.id}`);
        expect(blockedList.status).toBe(403);

        const dummyImg = await makeDummyUpload(`dm-rejected-${Date.now()}.png`);
        const blockedImg = await strangerAgent
            .post(`/api/dms/${friendA.id}/images`)
            .attach('image', dummyImg);
        expect(blockedImg.status).toBe(403);

        // Verify Multer's uploaded file for stranger was unlinked on 403
        const filesAfter = await fs.readdir(uploadDir);
        expect(filesAfter.some((f) => f.startsWith(`image-${stranger.id}-`))).toBe(false);
    });

    it('tracks unread counts across text, sticker, and image DMs and marks read on fetch', async () => {
        const msg1 = await createDirectMessage(friendA.id, friendB.id, {
            content: 'hey bob, hop in',
        });
        expect(msg1.senderId).toBe(friendA.id);
        expect(msg1.recipientId).toBe(friendB.id);
        expect(msg1.username).toBe('dm_alice');

        const msg2 = await createDirectMessage(friendA.id, friendB.id, {
            stickerUrl: '/uploads/sticker-test.png',
        });
        expect(msg2.stickerUrl).toBe('/uploads/sticker-test.png');

        const uploadSample = await makeDummyUpload(`dm-sample-${Date.now()}.png`);
        const imgRes = await agentA
            .post(`/api/dms/${friendB.id}/images`)
            .field('content', 'check this out')
            .attach('image', uploadSample);
        expect(imgRes.status).toBe(201);
        expect(imgRes.body.message.imageUrl).toMatch(/^\/uploads\/image-/);
        createdFiles.push(path.join(uploadDir, path.basename(imgRes.body.message.imageUrl)));

        // Bob has 3 unread messages from Alice
        const unreadRes = await agentB.get('/api/dms/unread');
        expect(unreadRes.status).toBe(200);
        expect(unreadRes.body.counts[friendA.id]).toBe(3);

        // Opening thread marks them read and clears unread count
        const threadRes = await agentB.get(`/api/dms/${friendA.id}`);
        expect(threadRes.status).toBe(200);
        expect(threadRes.body.messages.length).toBe(3);

        const afterReadUnread = await getUnreadCounts(friendB.id);
        expect(afterReadUnread).toEqual({});
    });

    it('enforces sender-only soft-delete, wipes payload, and unlinks DM image off disk', async () => {
        const uploadSample = await makeDummyUpload(`dm-del-${Date.now()}.png`);
        const imgRes = await agentA
            .post(`/api/dms/${friendB.id}/images`)
            .attach('image', uploadSample);
        expect(imgRes.status).toBe(201);
        const targetMsg = imgRes.body.message;
        expect(await fileExists(targetMsg.imageUrl)).toBe(true);

        // Recipient cannot delete sender's message
        await expect(
            softDeleteDirectMessage(friendB.id, targetMsg.id)
        ).rejects.toMatchObject({ status: 403 });

        // Sender soft-deletes -> payload nulled, deletedAt set, file unlinked, excluded from unread
        const deleted = await softDeleteDirectMessage(friendA.id, targetMsg.id);
        expect(deleted.id).toBe(targetMsg.id);
        expect(deleted.deletedAt).toBeTruthy();
        expect(await fileExists(targetMsg.imageUrl)).toBe(false);

        const unreadAfterDel = await getUnreadCounts(friendB.id);
        expect(unreadAfterDel).toEqual({});

        const thread = await getDirectMessages(friendB.id, friendA.id);
        const ghost = thread.find((m) => m.id === targetMsg.id);
        expect(ghost.content).toBeNull();
        expect(ghost.imageUrl).toBeNull();
        expect(ghost.deletedAt).toBeTruthy();
    });
});
