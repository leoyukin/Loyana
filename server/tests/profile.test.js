import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import db from '../src/db/index.js';

const uploadDir = path.resolve('uploads');
const uploadedUrls = [];

async function fileExists(fileUrl) {
    try {
        await fs.access(path.join(uploadDir, path.basename(fileUrl)));
        return true;
    } catch {
        return false;
    }
}

const tinyGifBuffer = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
describe('Profile Endpoints & GIF Role Perks', () => {
    beforeAll(async () => {
        await db.migrate.latest();
        await db.seed.run();
    });
    afterAll(async () => {
        for (const fileUrl of uploadedUrls) {
            try {
                await fs.unlink(path.join(uploadDir, path.basename(fileUrl)));
            } catch {
                // already unlinked by profile replacement
            }
        }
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
    it('allows a trusted user to upload a .gif avatar and update displayName + bio, then deletes old files on replacement', async () => {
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
            .attach('avatar', tinyGifBuffer, { filename: 'shiro.gif', contentType: 'image/gif' })
            .attach('banner', tinyGifBuffer, { filename: 'shiro-banner.gif', contentType: 'image/gif' });
        expect(res.status).toBe(200);
        expect(res.body.profile.displayName).toBe('Shiro 💖');
        expect(res.body.profile.avatarUrl).toContain('/uploads/avatar-');
        expect(res.body.profile.bannerUrl).toContain('/uploads/banner-');

        const firstAvatar = res.body.profile.avatarUrl;
        const firstBanner = res.body.profile.bannerUrl;
        uploadedUrls.push(firstAvatar, firstBanner);
        expect(await fileExists(firstAvatar)).toBe(true);
        expect(await fileExists(firstBanner)).toBe(true);

        await new Promise((r) => setTimeout(r, 10));

        const replaceRes = await trustedAgent
            .patch('/api/profile')
            .attach('avatar', tinyGifBuffer, { filename: 'shiro2.gif', contentType: 'image/gif' })
            .attach('banner', tinyGifBuffer, { filename: 'shiro2-banner.gif', contentType: 'image/gif' });
        expect(replaceRes.status).toBe(200);

        const secondAvatar = replaceRes.body.profile.avatarUrl;
        const secondBanner = replaceRes.body.profile.bannerUrl;
        uploadedUrls.push(secondAvatar, secondBanner);

        expect(secondAvatar).not.toBe(firstAvatar);
        expect(secondBanner).not.toBe(firstBanner);
        expect(await fileExists(firstAvatar)).toBe(false);
        expect(await fileExists(firstBanner)).toBe(false);
        expect(await fileExists(secondAvatar)).toBe(true);
        expect(await fileExists(secondBanner)).toBe(true);

        // Thought bubble: save, enforce 60-char cap, and clear with empty string
        const thoughtRes = await trustedAgent
            .patch('/api/profile/thought')
            .send({ thoughtText: '  eating ramen rn  ' });
        expect(thoughtRes.status).toBe(200);
        expect(thoughtRes.body.thoughtText).toBe('eating ramen rn');

        const tooLongRes = await trustedAgent
            .patch('/api/profile/thought')
            .send({ thoughtText: 'a'.repeat(61) });
        expect(tooLongRes.status).toBe(400);

        const clearRes = await trustedAgent
            .patch('/api/profile/thought')
            .send({ thoughtText: '   ' });
        expect(clearRes.status).toBe(200);
        expect(clearRes.body.thoughtText).toBeNull();
    });
});