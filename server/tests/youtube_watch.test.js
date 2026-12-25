import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    parseYoutubeUrl,
    enqueueVideo,
    applyWatchAction,
    serializeWatchState,
    clearWatchRoom,
} from '../src/services/youtube.service.js';

describe('Watch Together (youtube.service)', () => {
    const roomId = 777;
    const hostUser = { id: 1, username: 'anakin' };
    const guestUser = { id: 2, username: 'shrio' };

    beforeEach(() => {
        clearWatchRoom(roomId);
        vi.spyOn(globalThis, 'fetch').mockResolvedValue({
            ok: true,
            json: async () => ({
                title: 'Test Video Title',
                thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
            }),
        });
    });

    afterEach(() => {
        clearWatchRoom(roomId);
        vi.restoreAllMocks();
    });

    it('parses watch, youtu.be, shorts, embed, live URLs with ?t= and rejects spoofed hosts', () => {
        expect(parseYoutubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=95s')).toEqual({
            videoId: 'dQw4w9WgXcQ',
            startSec: 95,
        });
        expect(parseYoutubeUrl('https://youtu.be/dQw4w9WgXcQ?t=42')).toEqual({
            videoId: 'dQw4w9WgXcQ',
            startSec: 42,
        });
        expect(parseYoutubeUrl('https://youtube.com/shorts/abcdefghijk')).toEqual({
            videoId: 'abcdefghijk',
            startSec: 0,
        });
        expect(parseYoutubeUrl('https://m.youtube.com/embed/1234567890a')).toEqual({
            videoId: '1234567890a',
            startSec: 0,
        });
        expect(parseYoutubeUrl('https://www.youtube.com/live/ABCDEFGHIJK')).toEqual({
            videoId: 'ABCDEFGHIJK',
            startSec: 0,
        });

        expect(() => parseYoutubeUrl('not-a-url')).toThrow();
        expect(() => parseYoutubeUrl('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ')).toThrow();
        expect(() => parseYoutubeUrl('https://www.youtube.com/watch?v=short')).toThrow();
    });

    it('enqueues videos, syncs play/pause/seek, prevents double-skip on ended, and enforces host lock', async () => {
        const s1 = await enqueueVideo(roomId, 'https://youtu.be/dQw4w9WgXcQ?t=30', hostUser);
        expect(s1.current.videoId).toBe('dQw4w9WgXcQ');
        expect(s1.current.title).toBe('Test Video Title');
        expect(s1.playing).toBe(true);
        expect(s1.positionSec).toBeGreaterThanOrEqual(30);
        expect(s1.hostId).toBe(hostUser.id);
        expect(s1.queue).toHaveLength(0);

        // Second video queues behind the first
        const s2 = await enqueueVideo(roomId, 'https://www.youtube.com/watch?v=abcdefghijk', guestUser);
        expect(s2.queue).toHaveLength(1);
        expect(s2.queue[0].videoId).toBe('abcdefghijk');

        // Pause & seek by guest allowed while co-control is open
        const paused = applyWatchAction(roomId, guestUser.id, { type: 'pause', positionSec: 55 });
        expect(paused.playing).toBe(false);
        expect(paused.positionSec).toBe(55);

        const sought = applyWatchAction(roomId, guestUser.id, { type: 'seek', positionSec: 120 });
        expect(sought.positionSec).toBe(120);

        // Host locks controls -> guest blocked with 403, host still allowed
        expect(() =>
            applyWatchAction(roomId, guestUser.id, { type: 'toggle_host_lock' })
        ).toThrow();

        const locked = applyWatchAction(roomId, hostUser.id, { type: 'toggle_host_lock' });
        expect(locked.hostOnly).toBe(true);

        let guestErr = null;
        try {
            applyWatchAction(roomId, guestUser.id, { type: 'play' });
        } catch (err) {
            guestErr = err;
        }
        expect(guestErr?.status).toBe(403);

        // 'ended' still advances even when locked, and a duplicate 'ended' for the old itemId is ignored
        const firstId = locked.current.id;
        const afterEnd1 = applyWatchAction(roomId, guestUser.id, { type: 'ended', itemId: firstId });
        expect(afterEnd1.current.videoId).toBe('abcdefghijk');
        expect(afterEnd1.queue).toHaveLength(0);

        const afterEndDup = applyWatchAction(roomId, hostUser.id, { type: 'ended', itemId: firstId });
        expect(afterEndDup.current.videoId).toBe('abcdefghijk');

        // Skip empties current and resets host lock cleanly
        const emptied = applyWatchAction(roomId, hostUser.id, { type: 'skip' });
        expect(emptied.current).toBeNull();
        expect(emptied.playing).toBe(false);
        expect(emptied.hostOnly).toBe(false);
        expect(serializeWatchState(roomId).current).toBeNull();
    });
});
