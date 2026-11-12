import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import db from '../src/db/index.js';


const tinyGifBuffer = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
describe('Profile Endpoints & GIF Role Perks', () => {
    beforeAll(async () => {
        await db.migrate.latest();
        await db.seed.run();
    });
    afterAll(async () => {
        await db.destroy();
    });
    it('blocks a member role from uploading an animated .gif avatar with 403', async () => {
        const memberAgent = request.agent(app);
        await memberAgent.post('/api/auth/register').send({
            email: 'member@test.com',
            username: 'kuro_member',
            password: 'password123',
            inviteCode: 'LOYANA-FRIEND-01',
        });
        const res = await memberAgent
            .patch('/api/profile')
            .field('displayName', 'Kuro')
            .attach('avatar', tinyGifBuffer, { filename: 'cool.gif', contentType: 'image/gif' });
        expect(res.status).toBe(403);
    });
    it('allows a trusted user to upload a .gif avatar and update displayName + bio', async () => {
        const trustedAgent = request.agent(app);
        await trustedAgent.post('/api/auth/register').send({
            email: 'gf@test.com',
            username: 'shiro_trusted',
            password: 'password123',
            inviteCode: 'LOYANA-TRUSTED-01',
        });
        const res = await trustedAgent
            .patch('/api/profile')
            .field('displayName', 'Shiro 💖')
            .field('bio', 'Late night lo-fi vibes')
            .attach('avatar', tinyGifBuffer, { filename: 'shiro.gif', contentType: 'image/gif' });
        expect(res.status).toBe(200);
        expect(res.body.profile.displayName).toBe('Shiro 💖');
        expect(res.body.profile.avatarUrl).toContain('/uploads/avatar-');
    });
});