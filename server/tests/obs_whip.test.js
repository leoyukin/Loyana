import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import db from '../src/db/index.js';
import { registerUser } from '../src/services/auth.service.js';
import { createInviteCode } from '../src/services/admin.service.js';
import {
    createRoom,
    deleteRoom,
    inviteFriendToRoom,
    respondToRoomInvite,
    listUserRooms,
    resetRoomStreamKey,
    verifyRoomStreamKey,
} from '../src/services/room.service.js';
import { handleMediaMtxAuth } from '../src/services/mediamtx.service.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
});

afterAll(async () => {
    await db.destroy();
});

describe('OBS WHIP — Per-Member Stream Keys & MediaMTX Auth', () => {
    let admin;
    let partner;
    let room;

    beforeAll(async () => {
        await db.migrate.latest();
        await db.seed.run();
        admin = await db('users').where({ role: 'admin' }).first();

        const invite = await createInviteCode(admin.id, {
            code: 'OBS-TEST-INV',
            maxUses: 5,
        });

        partner = await registerUser({
            email: 'obspartner@test.com',
            username: 'obs_partner',
            password: 'password123',
            inviteCode: invite.code,
        });

        room = await createRoom(admin.id, { name: 'OBS Lounge' });
        const inv = await inviteFriendToRoom(admin.id, room.id, partner.username);
        await respondToRoomInvite(partner.id, inv.inviteId, 'accept');
    });

    it('issues isolated per-member streamKeys and rotates independently', async () => {
        const adminRoom = (await listUserRooms(admin.id)).find((r) => r.id === room.id);
        const partnerRoom = (await listUserRooms(partner.id)).find((r) => r.id === room.id);

        expect(adminRoom.streamKey).toMatch(/^[a-f0-9]{32}$/);
        expect(partnerRoom.streamKey).toMatch(/^[a-f0-9]{32}$/);
        expect(adminRoom.streamKey).not.toBe(partnerRoom.streamKey);

        // Neither member list leaks stream_key
        expect(adminRoom.members.every((m) => m.streamKey === undefined && m.stream_key === undefined)).toBe(true);

        // Verify resolves exact member identity
        expect(await verifyRoomStreamKey(room.id, adminRoom.streamKey)).toEqual({
            userId: admin.id,
            username: admin.username,
        });
        expect(await verifyRoomStreamKey(room.id, partnerRoom.streamKey)).toEqual({
            userId: partner.id,
            username: partner.username,
        });
        expect(await verifyRoomStreamKey(room.id, 'wrong-key')).toBeNull();

        // Rotating admin key keeps partner key intact
        const rotated = await resetRoomStreamKey(admin.id, room.id);
        expect(rotated.streamKey).toMatch(/^[a-f0-9]{32}$/);
        expect(rotated.streamKey).not.toBe(adminRoom.streamKey);
        expect(await verifyRoomStreamKey(room.id, adminRoom.streamKey)).toBeNull();
        expect(await verifyRoomStreamKey(room.id, rotated.streamKey)).toEqual({
            userId: admin.id,
            username: admin.username,
        });
        expect(await verifyRoomStreamKey(room.id, partnerRoom.streamKey)).toEqual({
            userId: partner.id,
            username: partner.username,
        });
    });

    it('authorizes MediaMTX read and WHIP/RTMP/query publish tokens cleanly', async () => {
        const adminKey = (await listUserRooms(admin.id)).find((r) => r.id === room.id).streamKey;
        const path = `room_${room.id}`;

        // Bad path or bad key
        expect(await handleMediaMtxAuth({ path: 'bad_path', action: 'read' })).toEqual({ ok: false, status: 401 });
        expect(await handleMediaMtxAuth({ path, action: 'publish', token: 'nope' })).toEqual({ ok: false, status: 401 });

        // Browser WHEP viewer read allowed
        expect(await handleMediaMtxAuth({ path, action: 'read' })).toEqual({ ok: true, status: 200 });

        vi.useFakeTimers();
        let ready = true;
        globalThis.fetch = vi.fn(async () => ({
            json: async () => ({ items: ready ? [{ name: path, ready: true }] : [] }),
        }));

        // WHIP Bearer token
        expect(await handleMediaMtxAuth({ path, action: 'publish', token: adminKey })).toEqual({
            ok: true,
            status: 200,
        });
        await vi.advanceTimersByTimeAsync(1600);

        // End stream so poll loop clears cleanly
        ready = false;
        await vi.advanceTimersByTimeAsync(1600);

        // RTMP password & query string key both authenticate cleanly
        ready = true;
        expect(await handleMediaMtxAuth({ path, action: 'publish', password: adminKey })).toEqual({
            ok: true,
            status: 200,
        });
        await vi.advanceTimersByTimeAsync(1600);
        ready = false;
        await vi.advanceTimersByTimeAsync(1600);

        ready = true;
        expect(await handleMediaMtxAuth({ path, action: 'publish', query: `key=${adminKey}` })).toEqual({
            ok: true,
            status: 200,
        });
        await vi.advanceTimersByTimeAsync(1600);
        ready = false;
        await vi.advanceTimersByTimeAsync(1600);
    });

    it('rejects verifyRoomStreamKey for soft-deleted rooms', async () => {
        const partnerKey = (await listUserRooms(partner.id)).find((r) => r.id === room.id).streamKey;
        await deleteRoom(admin.id, room.id);
        expect(await verifyRoomStreamKey(room.id, partnerKey)).toBeNull();
    });
});
