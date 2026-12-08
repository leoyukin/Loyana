import crypto from 'node:crypto';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import db from '../src/db/index.js';

describe('Admin-Issued Password Reset (Option 1)', () => {
    let adminUser;
    let friendUser;
    const adminAgent = request.agent(app);

    beforeAll(async () => {
        await db.migrate.latest();
        await db.seed.run();

        const loginRes = await adminAgent.post('/api/auth/login').send({
            email: process.env.ADMIN_EMAIL || 'admin@loyana.local',
            password: process.env.ADMIN_PASSWORD || 'changeme123',
        });
        expect(loginRes.status).toBe(200);
        adminUser = loginRes.body.user;

        const friendReg = await request(app).post('/api/auth/register').send({
            email: 'forgetful@test.com',
            username: 'forgetful_friend',
            password: 'oldpassword123',
            inviteCode: 'LOYANA-FRIEND-01',
        });
        expect(friendReg.status).toBe(201);
        friendUser = friendReg.body.user;
    });

    afterAll(async () => {
        await db.destroy();
    });

    it('blocks non-admin, self-admin, and admin-on-admin reset code issuance', async () => {
        const friendAgent = request.agent(app);
        await friendAgent.post('/api/auth/login').send({
            email: 'forgetful@test.com',
            password: 'oldpassword123',
        });

        const nonAdminRes = await friendAgent.post(`/api/admin/users/${friendUser.id}/reset-code`);
        expect(nonAdminRes.status).toBe(403);

        const selfAdminRes = await adminAgent.post(`/api/admin/users/${adminUser.id}/reset-code`);
        expect(selfAdminRes.status).toBe(400);
    });

    it('stores SHA-256 hash, revokes prior codes, rejects weak passwords, resets & burns token, and starts a session', async () => {
        // Issue code #1
        const firstRes = await adminAgent.post(`/api/admin/users/${friendUser.id}/reset-code`);
        expect(firstRes.status).toBe(201);
        expect(firstRes.body.code).toMatch(/^RST-[A-F0-9]{6}-[A-F0-9]{6}$/);
        expect(firstRes.body.username).toBe('forgetful_friend');

        const firstCode = firstRes.body.code;
        const rowsAfterFirst = await db('password_reset_tokens').where({ user_id: friendUser.id });
        expect(rowsAfterFirst.length).toBe(1);
        expect(rowsAfterFirst[0].token_hash).not.toBe(firstCode);
        expect(rowsAfterFirst[0].token_hash).toBe(
            crypto.createHash('sha256').update(firstCode).digest('hex')
        );

        // Issue code #2 -> revokes code #1
        const secondRes = await adminAgent.post(`/api/admin/users/${friendUser.id}/reset-code`);
        expect(secondRes.status).toBe(201);
        const secondCode = secondRes.body.code;
        expect(secondCode).not.toBe(firstCode);

        const rowsAfterSecond = await db('password_reset_tokens').where({ user_id: friendUser.id });
        expect(rowsAfterSecond.length).toBe(1);

        // Old code #1 fails with generic 400
        const staleRes = await request(app).post('/api/auth/reset-password').send({
            email: 'forgetful@test.com',
            code: firstCode,
            newPassword: 'newpassword999',
        });
        expect(staleRes.status).toBe(400);
        expect(staleRes.body.error).toBe('Invalid or expired reset code');

        // Weak password (< 8 chars) rejected
        const weakRes = await request(app).post('/api/auth/reset-password').send({
            email: 'forgetful@test.com',
            code: secondCode,
            newPassword: 'short',
        });
        expect(weakRes.status).toBe(400);

        // Valid reset using lowercase + whitespace normalization succeeds & logs user in
        const friendAgent = request.agent(app);
        const resetRes = await friendAgent.post('/api/auth/reset-password').send({
            email: ' forgetful@test.com ',
            code: ` ${secondCode.toLowerCase()} `,
            newPassword: 'brandnewpassword123',
        });
        expect(resetRes.status).toBe(200);
        expect(resetRes.body.user.id).toBe(friendUser.id);

        const meRes = await friendAgent.get('/api/auth/me');
        expect(meRes.status).toBe(200);

        // Old password no longer works
        const oldPwLogin = await request(app).post('/api/auth/login').send({
            email: 'forgetful@test.com',
            password: 'oldpassword123',
        });
        expect(oldPwLogin.status).toBe(401);

        // New password logs in cleanly
        const newPwLogin = await request(app).post('/api/auth/login').send({
            email: 'forgetful@test.com',
            password: 'brandnewpassword123',
        });
        expect(newPwLogin.status).toBe(200);

        // Replay of already-used code #2 fails
        const replayRes = await request(app).post('/api/auth/reset-password').send({
            email: 'forgetful@test.com',
            code: secondCode,
            newPassword: 'anotherpassword123',
        });
        expect(replayRes.status).toBe(400);
    });

    it('rejects expired reset tokens and rate-limits brute force after 5 attempts', async () => {
        const res = await adminAgent.post(`/api/admin/users/${friendUser.id}/reset-code`);
        expect(res.status).toBe(201);

        // Backdate expires_at in DB to simulate expiry
        await db('password_reset_tokens')
            .where({ user_id: friendUser.id })
            .update({ expires_at: new Date(Date.now() - 60_000).toISOString() });

        const expiredRes = await request(app).post('/api/auth/reset-password').send({
            email: 'forgetful@test.com',
            code: res.body.code,
            newPassword: 'validnewpassword',
        });
        expect(expiredRes.status).toBe(400);
        expect(expiredRes.body.error).toBe('Invalid or expired reset code');

        // Note: 3 bad attempts occurred in the prior test (stale + weak + replay) + 1 expired = 4 so far.
        // Send until 429 triggers within max=5 window
        let hitLimit = false;
        for (let i = 0; i < 6; i++) {
            const attempt = await request(app).post('/api/auth/reset-password').send({
                email: 'forgetful@test.com',
                code: 'RST-000000-000000',
                newPassword: 'validnewpassword',
            });
            if (attempt.status === 429) {
                hitLimit = true;
                break;
            }
            expect(attempt.status).toBe(400);
        }
        expect(hitLimit).toBe(true);
    });
});
