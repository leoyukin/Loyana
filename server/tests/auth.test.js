import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../src/app.js";
import db from "../src/db/index.js";

describe('Auth & Security Bouncers', () => {
    beforeAll(async () => {
        await db.migrate.latest();
        await db.seed.run();
    });

    afterAll(async () => {
        await db.destroy();
    });

    it('blocks unauthenticated stranger from /api/auth/me with 401', async () => {
        const res = await request(app).get('/api/auth/me');
        expect(res.status).toBe(401);
    })

    it('blocks registration with a fake invite code with 400', async () => {
        const res = await request(app).post('/api/auth/register').send({
            email: 'hackerman@evil.com',
            username: 'hacker',
            password: 'password123',
            inviteCode: 'FAKE-CODE-999',
        });
        expect(res.status).toBe(400);
    });

    it('allows a frient to register with LOYANA-FRIEND-01, but blocks them from admin rout with 403', async () => {
        const friendAgent = request.agent(app);

        const regRes = await friendAgent.post('/api/auth/register').send({
            email: 'friend@test.com',
            username: 'friend1',
            password: 'password123',
            inviteCode: 'LOYANA-FRIEND-01',
        });
        expect(regRes.status).toBe(201);
        expect(regRes.body.user.role).toBe('member');

        const adminRes = await friendAgent.get('/api/auth/login-attempts');
        expect(adminRes.status).toBe(403); // forbidden

    });

    it('rejects wrong password with 401 and rate-limits after 5 attempts with 429', async () => {
        for (let i = 1; i <= 5; i++) {
            const res = await request(app).post('/api/auth/login').send({
                email: 'admin@loyana.local',
                password: 'wrongpassword',
            });
            expect(res.status).toBe(401); //unauth
        }

        const blockedRes = await request(app).post('/api/auth/login').send({
            email: 'admin@loyana.local',
            password: 'wrongpassword',
        });
        expect(blockedRes.status).toBe(429); // too many requests
    });

});