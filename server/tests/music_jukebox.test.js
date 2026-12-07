import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
    enqueueTrack,
    applyJukeboxAction,
    clearRoomJukebox,
    cleanupMusicOnBoot,
    serializeJukebox,
} from '../src/services/music.service.js';

const musicDir = path.resolve('uploads', 'music');
const createdFiles = [];

async function makeDummyTrack(name, title = name) {
    await fs.mkdir(musicDir, { recursive: true });
    const fullPath = path.join(musicDir, name);
    await fs.writeFile(fullPath, 'dummy-audio-bytes');
    createdFiles.push(fullPath);
    return {
        id: `track-${name}`,
        title,
        artist: 'Test Artist',
        artworkUrl: null,
        audioUrl: `/uploads/music/${name}`,
        durationSec: 180,
        addedBy: 'tester',
        sourceType: 'upload',
    };
}

async function audioExists(audioUrl) {
    const fullPath = path.join(musicDir, path.basename(audioUrl));
    try {
        await fs.access(fullPath);
        return true;
    } catch {
        return false;
    }
}

afterEach(async () => {
    vi.useRealTimers();
    await clearRoomJukebox(901);
    await clearRoomJukebox(902);
    for (const fullPath of createdFiles.splice(0)) {
        try {
            await fs.unlink(fullPath);
        } catch {
            // already deleted
        }
    }
});

describe('Music Jukebox Service — Queue, Race Guard, Clock Snapshots & Cleanup', () => {
    it('auto-plays first track, queues remaining, and unlinks skipped/removed files', async () => {
        const suffix = Date.now();
        const t1 = await makeDummyTrack(`test-1-${suffix}.mp3`, 'Song One');
        const t2 = await makeDummyTrack(`test-2-${suffix}.mp3`, 'Song Two');
        const t3 = await makeDummyTrack(`test-3-${suffix}.mp3`, 'Song Three');

        const s1 = await enqueueTrack(901, t1);
        expect(s1.roomId).toBe(901);
        expect(s1.current.id).toBe(t1.id);
        expect(s1.playing).toBe(true);
        expect(s1.queue.length).toBe(0);

        await enqueueTrack(901, t2);
        const s3 = await enqueueTrack(901, t3);
        expect(s3.queue.map((t) => t.id)).toEqual([t2.id, t3.id]);

        // Remove t2 from queue -> deletes t2 off disk
        const afterRemove = await applyJukeboxAction(901, { type: 'remove', trackId: t2.id });
        expect(afterRemove.queue.map((t) => t.id)).toEqual([t3.id]);
        expect(await audioExists(t2.audioUrl)).toBe(false);

        // Skip t1 -> deletes t1 off disk and promotes t3
        const afterSkip = await applyJukeboxAction(901, { type: 'skip' });
        expect(await audioExists(t1.audioUrl)).toBe(false);
        expect(afterSkip.current.id).toBe(t3.id);
        expect(afterSkip.queue.length).toBe(0);
    });

    it('prevents double-skip race when both clients emit ended for the same trackId', async () => {
        const suffix = Date.now();
        const t1 = await makeDummyTrack(`race-1-${suffix}.mp3`, 'First');
        const t2 = await makeDummyTrack(`race-2-${suffix}.mp3`, 'Second');

        await enqueueTrack(901, t1);
        await enqueueTrack(901, t2);

        // First client ends t1 -> promotes t2
        const afterFirstEnded = await applyJukeboxAction(901, { type: 'ended', trackId: t1.id });
        expect(afterFirstEnded.current.id).toBe(t2.id);

        // Second client fires stale ended for t1 -> ignored! t2 stays playing
        const afterDuplicateEnded = await applyJukeboxAction(901, { type: 'ended', trackId: t1.id });
        expect(afterDuplicateEnded.current.id).toBe(t2.id);
        expect(await audioExists(t2.audioUrl)).toBe(true);
    });

    it('snapshots live position across lofi rate changes and cleans up on room clear / boot', async () => {
        vi.useFakeTimers();
        const suffix = Date.now();
        const t1 = await makeDummyTrack(`clock-1-${suffix}.mp3`, 'Clock');
        const t2 = await makeDummyTrack(`clock-2-${suffix}.mp3`, 'Queued');

        await enqueueTrack(902, t1);
        await enqueueTrack(902, t2);

        // 10s elapsed at 1.0x speed
        await vi.advanceTimersByTimeAsync(10000);
        const lofiState = await applyJukeboxAction(902, { type: 'preset', preset: 'lofi' });
        expect(lofiState.preset).toBe('lofi');
        expect(Math.round(lofiState.positionSec)).toBe(10);

        // 10s elapsed at 0.93x speed -> ~19.3s total
        await vi.advanceTimersByTimeAsync(10000);
        const progressed = serializeJukebox(902);
        expect(progressed.positionSec).toBeCloseTo(19.3, 1);

        // Room clear deletes current + queued files
        await clearRoomJukebox(902);
        expect(await audioExists(t1.audioUrl)).toBe(false);
        expect(await audioExists(t2.audioUrl)).toBe(false);

        // Boot cleanup removes any orphaned file in uploads/music
        const orphan = await makeDummyTrack(`orphan-${suffix}.mp3`, 'Orphan');
        expect(await audioExists(orphan.audioUrl)).toBe(true);
        await cleanupMusicOnBoot();
        expect(await audioExists(orphan.audioUrl)).toBe(false);
    });

    it('loops track on ended when repeat is enabled and updates room volume without mutating clockUpdatedAt', async () => {
        vi.useFakeTimers();
        const suffix = Date.now();
        const t1 = await makeDummyTrack(`rep-1-${suffix}.mp3`, 'Repeat Track');
        const t2 = await makeDummyTrack(`rep-2-${suffix}.mp3`, 'Next Track');

        await enqueueTrack(901, t1);
        await enqueueTrack(901, t2);
        await vi.advanceTimersByTimeAsync(15000);

        const toggled = await applyJukeboxAction(901, { type: 'repeat' });
        expect(toggled.repeat).toBe(true);
        const clockBeforeVol = toggled.clockUpdatedAt;

        // Volume updates clamp cleanly without shifting transport clockUpdatedAt
        const volLow = await applyJukeboxAction(901, { type: 'volume', volume: -0.5 });
        expect(volLow.volume).toBe(0);
        expect(volLow.clockUpdatedAt).toBe(clockBeforeVol);

        const volHigh = await applyJukeboxAction(901, { type: 'volume', volume: 2 });
        expect(volHigh.volume).toBe(1);

        const volBg = await applyJukeboxAction(901, { type: 'volume', volume: 0.2 });
        expect(volBg.volume).toBe(0.2);
        expect(volBg.clockUpdatedAt).toBe(clockBeforeVol);

        // Ending while repeat=true keeps t1 on disk, resets position to 0, and guards against duplicate ended
        await vi.advanceTimersByTimeAsync(5000);
        const looped = await applyJukeboxAction(901, { type: 'ended', trackId: t1.id });
        expect(looped.current.id).toBe(t1.id);
        expect(looped.playing).toBe(true);
        expect(looped.positionSec).toBe(0);
        expect(looped.clockUpdatedAt).toBeGreaterThan(clockBeforeVol);
        expect(await audioExists(t1.audioUrl)).toBe(true);

        await vi.advanceTimersByTimeAsync(500);
        const dupEnded = await applyJukeboxAction(901, { type: 'ended', trackId: t1.id });
        expect(dupEnded.current.id).toBe(t1.id);
        expect(dupEnded.clockUpdatedAt).toBe(looped.clockUpdatedAt);

        // Disabling repeat advances to t2 and unlinks t1 on ended
        const repeatOff = await applyJukeboxAction(901, { type: 'repeat' });
        expect(repeatOff.repeat).toBe(false);

        const advanced = await applyJukeboxAction(901, { type: 'ended', trackId: t1.id });
        expect(advanced.current.id).toBe(t2.id);
        expect(await audioExists(t1.audioUrl)).toBe(false);
    });
});
