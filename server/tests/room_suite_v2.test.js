import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import db from '../src/db/index.js';
import { registerUser } from '../src/services/auth.service.js';
import { createInviteCode, purgeDeletedRoomNow } from '../src/services/admin.service.js';
import {
    createRoom,
    deleteRoom,
    inviteFriendToRoom,
    respondToRoomInvite,
    updateRoomBackground,
    clearRoomBackground,
    createRoomMessage,
    getRoomMessages,
    softDeleteMessage,
    listUserRooms,
    updateRoomDetails,
    transferRoomOwnership,
    bumpRoomStreak,
    toggleMessageReaction,
} from '../src/services/room.service.js';

const uploadDir = path.resolve('uploads');
const createdFiles = [];

async function makeDummyUpload(name) {
    await fs.mkdir(uploadDir, { recursive: true });
    const fullPath = path.join(uploadDir, name);
    await fs.writeFile(fullPath, 'dummy-image-bytes');
    createdFiles.push(fullPath);
    return `/uploads/${name}`;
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

afterAll(async () => {
    for (const fullPath of createdFiles) {
        try {
            await fs.unlink(fullPath);
        } catch {
            // already deleted during test
        }
    }
    await db.destroy();
});

describe('Room Suite v2 — Shared Backgrounds, Chat Images & Disk Cleanup', () => {
    let admin;
    let guest;
    let outsider;
    let room;

    beforeAll(async () => {
        await db.migrate.latest();
        await db.seed.run();
        admin = await db('users').where({ role: 'admin' }).first();

        const invite = await createInviteCode(admin.id, {
            code: 'SUITE-V2-INV',
            maxUses: 5,
        });

        guest = await registerUser({
            email: 'suiteguest@test.com',
            username: 'suite_guest',
            password: 'password123',
            inviteCode: invite.code,
        });

        outsider = await registerUser({
            email: 'suiteoutsider@test.com',
            username: 'suite_outsider',
            password: 'password123',
            inviteCode: invite.code,
        });

        room = await createRoom(admin.id, { name: 'Lounge Two' });
        const roomInv = await inviteFriendToRoom(admin.id, room.id, guest.username);
        await respondToRoomInvite(guest.id, roomInv.inviteId, 'accept');
    });

    it('lets owner and accepted guest change/reset bg, cleans old files, and blocks non-members', async () => {
        const suffix = Date.now();
        const bg1 = await makeDummyUpload(`test-bg-1-${suffix}.png`);
        const bg2 = await makeDummyUpload(`test-bg-2-${suffix}.png`);
        const bgBad = await makeDummyUpload(`test-bg-bad-${suffix}.png`);

        expect(await fileExists(bg1)).toBe(true);

        // Non-member gets 403 and their uploaded file is cleaned up
        await expect(updateRoomBackground(outsider.id, room.id, bgBad)).rejects.toMatchObject({
            status: 403,
        });
        expect(await fileExists(bgBad)).toBe(false);

        // Owner sets bg1
        const ownerRes = await updateRoomBackground(admin.id, room.id, bg1);
        expect(ownerRes).toEqual({ roomId: room.id, bgUrl: bg1 });
        expect((await listUserRooms(admin.id)).find((r) => r.id === room.id).bgUrl).toBe(bg1);

        // Accepted guest replaces bg1 -> bg2 (bg1 deleted off disk)
        const guestRes = await updateRoomBackground(guest.id, room.id, bg2);
        expect(guestRes).toEqual({ roomId: room.id, bgUrl: bg2 });
        expect(await fileExists(bg1)).toBe(false);
        expect(await fileExists(bg2)).toBe(true);

        // Guest resets background -> null (bg2 deleted off disk)
        const resetRes = await clearRoomBackground(guest.id, room.id);
        expect(resetRes).toEqual({ roomId: room.id, bgUrl: null });
        expect(await fileExists(bg2)).toBe(false);
        expect((await listUserRooms(guest.id)).find((r) => r.id === room.id).bgUrl).toBeNull();
    });

    it('stores chat image messages and unlinks the image file on soft-delete', async () => {
        const suffix = Date.now();
        const imgUrl = await makeDummyUpload(`test-chat-del-${suffix}.png`);

        const msg = await createRoomMessage(guest.id, room.id, {
            content: 'check this out',
            imageUrl: imgUrl,
        });
        expect(msg.imageUrl).toBe(imgUrl);

        const history = await getRoomMessages(admin.id, room.id);
        expect(history.some((m) => m.id === msg.id && m.imageUrl === imgUrl)).toBe(true);
        expect(await fileExists(imgUrl)).toBe(true);

        await softDeleteMessage(guest.id, msg.id);
        expect(await fileExists(imgUrl)).toBe(false);

        const row = await db('messages').where({ id: msg.id }).first();
        expect(row.image_url).toBeNull();
        expect(row.deleted_at).not.toBeNull();
    });

    it('lets room owner edit name/avatar/banner (deleting old files) and transfer ownership to an accepted member', async () => {
        const suffix = Date.now();
        const av1 = await makeDummyUpload(`room-av-1-${suffix}.png`);
        const av2 = await makeDummyUpload(`room-av-2-${suffix}.png`);
        const bn1 = await makeDummyUpload(`room-bn-1-${suffix}.png`);
        const bn2 = await makeDummyUpload(`room-bn-2-${suffix}.png`);
        const guestAv = await makeDummyUpload(`room-av-guest-${suffix}.png`);

        // Non-owner blocked with 403 and uploaded file cleaned up
        await expect(
            updateRoomDetails(guest.id, room.id, { name: 'Hacked', avatarUrl: guestAv })
        ).rejects.toMatchObject({ status: 403 });
        expect(await fileExists(guestAv)).toBe(false);

        // Owner sets initial avatar + banner + renamed room
        const firstEdit = await updateRoomDetails(admin.id, room.id, {
            name: 'Midnight Den',
            avatarUrl: av1,
            bannerUrl: bn1,
        });
        expect(firstEdit.name).toBe('Midnight Den');
        expect(firstEdit.avatarUrl).toBe(av1);
        expect(firstEdit.bannerUrl).toBe(bn1);

        // Owner replaces avatar + banner -> old files deleted off disk
        const secondEdit = await updateRoomDetails(admin.id, room.id, {
            avatarUrl: av2,
            bannerUrl: bn2,
        });
        expect(secondEdit.avatarUrl).toBe(av2);
        expect(secondEdit.bannerUrl).toBe(bn2);
        expect(await fileExists(av1)).toBe(false);
        expect(await fileExists(bn1)).toBe(false);
        expect(await fileExists(av2)).toBe(true);
        expect(await fileExists(bn2)).toBe(true);

        // Cannot transfer ownership to outsider
        await expect(transferRoomOwnership(admin.id, room.id, outsider.id)).rejects.toMatchObject({
            status: 400,
        });

        // Transfer to accepted guest -> guest is now owner, old owner loses edit permission
        const transferred = await transferRoomOwnership(admin.id, room.id, guest.id);
        expect(transferred).toEqual({ roomId: room.id, ownerId: guest.id });
        await expect(updateRoomDetails(admin.id, room.id, { name: 'No Longer Mine' })).rejects.toMatchObject({
            status: 403,
        });

        // Transfer back to admin so the purge test below still owns the room
        await transferRoomOwnership(guest.id, room.id, admin.id);
    });

    it('tracks two-way room message streaks across consecutive days and toggles message emoji reactions', async () => {
        // Start clean so earlier tests in this file don't pre-populate today's senders
        await db('messages').where({ room_id: room.id }).del();
        await db('rooms').where({ id: room.id }).update({ streak_count: 0, streak_last_day: null });

        // One person messaging alone (even multiple times) must NOT fire a streak
        const solo1 = await createRoomMessage(admin.id, room.id, { content: 'anyone here?' });
        const solo2 = await createRoomMessage(admin.id, room.id, { content: 'still alone' });
        expect(solo1.streakCount).toBe(0);
        expect(solo1.streakChanged).toBe(false);
        expect(solo2.streakCount).toBe(0);
        expect(solo2.streakChanged).toBe(false);

        // Second member replies -> streak fires to Day 1
        const msg = await createRoomMessage(guest.id, room.id, { content: 'streak day 1!' });
        expect(msg.streakCount).toBe(1);
        expect(msg.streakChanged).toBe(true);

        // Same day does not double-count
        const sameDay = await bumpRoomStreak(room.id);
        expect(sameDay.changed).toBe(false);

        // Simulate yesterday's 4-day streak with only 1 sender today -> keeps 4 visible, doesn't bump yet
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        await db('messages').where({ room_id: room.id }).del();
        await db('rooms').where({ id: room.id }).update({ streak_count: 4, streak_last_day: yesterday });
        const waitingForPartner = await createRoomMessage(admin.id, room.id, { content: 'morning!' });
        expect(waitingForPartner.streakCount).toBe(4);
        expect(waitingForPartner.streakChanged).toBe(false);

        // Partner replies -> bumps 4 -> 5
        const partnerReply = await createRoomMessage(guest.id, room.id, { content: 'morning back!' });
        expect(partnerReply.streakCount).toBe(5);
        expect(partnerReply.streakChanged).toBe(true);

        // Reactions: outsider blocked, member toggles on & off, getRoomMessages includes reactions
        await expect(toggleMessageReaction(outsider.id, partnerReply.id, '🔥')).rejects.toMatchObject({ status: 403 });
        await expect(toggleMessageReaction(guest.id, partnerReply.id, '   ')).rejects.toMatchObject({ status: 400 });

        const added = await toggleMessageReaction(guest.id, partnerReply.id, '🔥');
        expect(added.reactions).toEqual([{ emoji: '🔥', userId: guest.id }]);

        const history = await getRoomMessages(admin.id, room.id);
        const target = history.find((m) => m.id === partnerReply.id);
        expect(target.reactions).toEqual([{ emoji: '🔥', userId: guest.id }]);

        const removed = await toggleMessageReaction(guest.id, partnerReply.id, '🔥');
        expect(removed.reactions).toEqual([]);
    });

    it('purges both room bg_url and remaining message image_url files before deleting a room', async () => {
        const suffix = Date.now();
        const finalBg = await makeDummyUpload(`test-purge-bg-${suffix}.png`);
        const finalChatImg = await makeDummyUpload(`test-purge-msg-${suffix}.png`);

        await updateRoomBackground(admin.id, room.id, finalBg);
        await createRoomMessage(admin.id, room.id, { imageUrl: finalChatImg });

        expect(await fileExists(finalBg)).toBe(true);
        expect(await fileExists(finalChatImg)).toBe(true);

        await deleteRoom(admin.id, room.id);
        await purgeDeletedRoomNow(room.id);

        expect(await fileExists(finalBg)).toBe(false);
        expect(await fileExists(finalChatImg)).toBe(false);
        expect(await db('rooms').where({ id: room.id }).first()).toBeUndefined();
    });
});
