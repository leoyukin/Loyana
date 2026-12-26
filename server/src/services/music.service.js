import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import fsSync from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const runFile = promisify(execFile);
const winGetBin = path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Links', 'yt-dlp.exe');
const YTDLP_BIN = process.env.YTDLP_BIN || (fsSync.existsSync(winGetBin) ? winGetBin : 'yt-dlp');

const musicDir = path.resolve('uploads', 'music');
const jukeboxes = new Map();
const VALID_PRESETS = ['clean', 'bg', 'lofi'];

export async function deleteMusicFile(audioUrl) {
    if (audioUrl) {
        try {
            await fs.unlink(path.join(musicDir, path.basename(audioUrl)));
        } catch {
            //
        }
    }

}

export async function cleanupMusicOnBoot() {
    try {
        const files = await fs.readdir(musicDir);
        for (const f of files) {
            await fs.unlink(path.join(musicDir, f));
        }
    } catch {
        //
    }

}

function getOrCreateJukebox(roomId) {
    const numericId = Number(roomId);
    if (!jukeboxes.has(numericId)) {
        jukeboxes.set(numericId, {
            queue: [],
            current: null,
            playing: false,
            positionSec: 0,
            updatedAt: Date.now(),
            preset: 'clean',
            repeat: false,
            volume: 0.65,
            lastRepeatedAt: 0,
        });
    }
    return jukeboxes.get(numericId);
}

// - Slower playback
function getRate(preset) {
    return preset === 'lofi' ? 0.93 : 1;
}

// - Stores a snapshot for late joiners that derive the live second on read
function getLivePosition(state) {
    if (!state.current) return 0;
    if (!state.playing) return state.positionSec;

    return state.positionSec + ((Date.now() - state.updatedAt) * getRate(state.preset)) / 1000;
}

export function serializeJukebox(roomId) {
    const state = getOrCreateJukebox(roomId);
    return {
        roomId: Number(roomId),
        current: state.current,
        queue: state.queue,
        playing: state.playing,
        positionSec: getLivePosition(state),
        preset: state.preset,
        repeat: Boolean(state.repeat),
        volume: typeof state.volume === 'number' ? state.volume : 0.65,
        clockUpdatedAt: state.updatedAt,
        updatedAt: Date.now(),
    };
}

export function buildUploadedTrack(file, username) {
    const rawTitle = path.basename(file.originalname, path.extname(file.originalname)).trim() || 'Untitled Track';
    return {
        id: crypto.randomUUID(),
        title: rawTitle,
        artist: 'Uploaded Audio',
        artworkUrl: null,
        audioUrl: `/uploads/music/${file.filename}`,
        durationSec: 0,
        addedBy: username,
        sourceType: 'upload'
    }
}

export async function enqueueTrack(roomId, track) {
    const state = getOrCreateJukebox(roomId);
    if (state.queue.length >= 15) {
        await deleteMusicFile(track.audioUrl);
        const err = new Error('Music queue is full (max 15 tracks)');
        err.status = 400;
        throw err;
    }
    if (!state.current) {
        state.current = track;
        state.playing = true;
        state.positionSec = 0;
        state.updatedAt = Date.now();
        state.lastRepeatedAt = 0;
    } else {
        state.queue.push(track);
    }

    return serializeJukebox(roomId);

}

async function advanceTrack(state) {
    if (state.current) {
        await deleteMusicFile(state.current.audioUrl);
        state.current = state.queue.shift() || null;
        state.playing = Boolean(state.current);
        state.positionSec = 0;
        state.updatedAt = Date.now();
        state.lastRepeatedAt = 0;
    }
}

export async function applyJukeboxAction(roomId, payload) {
    const state = getOrCreateJukebox(roomId);
    if (payload?.type === 'toggle') {
        if (state.current) {
            state.positionSec = getLivePosition(state);
            state.playing = !state.playing;
            state.updatedAt = Date.now();
        }
    }
    if (payload?.type === 'seek') {
        if (state.current && typeof payload.positionSec === 'number') {
            state.positionSec = Math.max(0, payload.positionSec);
            state.updatedAt = Date.now();
            state.lastRepeatedAt = 0;
        }
    }
    if (payload?.type === 'preset') {
        if (VALID_PRESETS.includes(payload.preset)) {
            state.positionSec = getLivePosition(state);
            state.updatedAt = Date.now();
            state.preset = payload.preset;
        }
    }
    if (payload?.type === 'repeat') {
        state.repeat = !state.repeat;
    }
    if (payload?.type === 'volume') {
        if (typeof payload.volume === 'number' && Number.isFinite(payload.volume)) {
            state.volume = Math.min(1, Math.max(0, Number(payload.volume.toFixed(2))));
        }
    }
    if (payload?.type === 'skip') {
        await advanceTrack(state);
    }
    if (payload?.type === 'ended') {
        if (state.current && state.current.id === payload.trackId) {
            if (state.repeat) {
                const now = Date.now();
                if (!state.lastRepeatedAt || now - state.lastRepeatedAt > 2000) {
                    state.positionSec = 0;
                    state.playing = true;
                    state.updatedAt = now;
                    state.lastRepeatedAt = now;
                }
            } else {
                await advanceTrack(state);
            }
        }
    }
    if (payload?.type === 'remove') {
        const idx = state.queue.findIndex((t) => t.id === payload.trackId);
        if (idx !== -1) {
            const [removed] = state.queue.splice(idx, 1);
            await deleteMusicFile(removed.audioUrl);
        }
    }
    return serializeJukebox(roomId);

}

export async function clearRoomJukebox(roomId) {
    const state = jukeboxes.get(Number(roomId));
    if (!state) return;
    jukeboxes.delete(Number(roomId));
    await deleteMusicFile(state.current?.audioUrl);
    for (const t of state.queue) {
        await deleteMusicFile(t.audioUrl);
    }

}

async function resloveMusicQuery(rawUrl) {
    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch {
        const err = new Error('Enter a valid Youtube, Spotify, or Apple Music URL');
        err.status = 400;
        throw err;
    }
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtube.com') || host === 'youtu.be') {
        return {
            target: rawUrl,
            sourceType: 'youtube',
            fallbackTitle: null,
            fallbackArt: null,
        }
    }
    if (host.includes('spotify.com')) {
        const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(rawUrl)}`);
        if (!res.ok) {
            const err = new Error('Could not read Spotify link');
            err.status = 400;
            throw err;
        }
        const meta = await res.json();
        return {
            target: `ytsearch1:${meta.title} audio`,
            sourceType: 'spotify',
            fallbackTitle: meta.title,
            fallbackArt: meta.thumbnail_url || null,
        }
    }

    if (host.includes('music.apple.com')) {
        const res = await fetch(rawUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        const html = await res.text();
        const m = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html);
        if (!m) {
            const err = new Error('Could not read Apple Music link')
            err.status = 400;
            throw err;
        }
        const cleanTitle = m[1].replace(/\s+on Apple Music$/i, '').trim();
        return {
            target: `ytsearch1:${cleanTitle} audio`,
            sourceType: 'apple',
            fallbackTitle: cleanTitle,
            fallbackArt: null,
        }
    }
    const err = new Error('Supported links: Youtube, Spotify, or Apple Music');
    err.status = 400;
    throw err;

}

export async function downloadTrackFromUrl(rawUrl, username, role = 'member') {
    const canUseExtended = role === 'admin' || role === 'trusted';
    const maxFileSize = canUseExtended ? '100M' : '30M';
    const maxDurationSec = canUseExtended ? 3600 : 900;
    const maxDurationLabel = canUseExtended ? '60-minute / 100MB' : '15-minute / 30MB';
    const resolved = await resloveMusicQuery(rawUrl);
    await fs.mkdir(musicDir, { recursive: true });
    const stamp = `yt-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const outputTemplate = path.join(musicDir, `${stamp}.%(ext)s`);
    const baseArgs = [
        '--no-playlist',
        '--js-runtimes', `node:${process.execPath}`,
        '--max-filesize', maxFileSize,
        '--match-filter', `duration <= ${maxDurationSec}`,
        '-f', 'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio',
        '--no-warnings',
        '--no-simulate',
        '--print-json',
        '-o', outputTemplate,
    ];
    if (process.env.YTDLP_POT_URL) {
        baseArgs.push('--extractor-args', `youtubepot-bgutilhttp:base_url=${process.env.YTDLP_POT_URL}`);
    }

    // Copy cookies to a per-request temp file so yt-dlp write-back never corrupts the master cookies.txt
    let tempCookiesPath = null;
    if (process.env.YTDLP_COOKIES_FILE && fsSync.existsSync(process.env.YTDLP_COOKIES_FILE)) {
        tempCookiesPath = path.join(os.tmpdir(), `loyana-yt-cookies-${stamp}.txt`);
        await fs.copyFile(process.env.YTDLP_COOKIES_FILE, tempCookiesPath);
    }

    let stdout;
    try {
        const primaryArgs = tempCookiesPath
            ? [...baseArgs, '--cookies', tempCookiesPath, resolved.target]
            : [...baseArgs, resolved.target];
        try {
            ({ stdout } = await runFile(YTDLP_BIN, primaryArgs, { maxBuffer: 10 * 1024 * 1024 }));
        } catch (firstErr) {
            const firstMsg = String(firstErr.stderr || firstErr.message || '');
            const looksLikeBotOrAuth = /sign in to confirm|not a bot|cookies/i.test(firstMsg);
            // If cookies expired, retry once cookie-free so a PO token provider (bgutil) can take over
            if (tempCookiesPath && looksLikeBotOrAuth) {
                console.warn('yt-dlp cookie run rejected by YouTube; retrying cookie-free...');
                ({ stdout } = await runFile(YTDLP_BIN, [...baseArgs, resolved.target], { maxBuffer: 10 * 1024 * 1024 }));
            } else {
                throw firstErr;
            }
        }
    } catch (err) {
        const errMsg = String(err.stderr || err.message || '');
        console.error('yt-dlp failed:', errMsg);
        const isBotBlock = /sign in to confirm|not a bot/i.test(errMsg);
        const outErr = new Error(
            isBotBlock
                ? 'YouTube temporarily blocked server audio extraction (try again or upload audio)'
                : `Could not extract audio (check link or ${maxDurationLabel} limit)`
        );
        outErr.status = 400;
        throw outErr;
    } finally {
        if (tempCookiesPath) {
            await fs.unlink(tempCookiesPath).catch(() => { });
        }
    }

    const lastLine = stdout.trim().split('\n').pop()
    const parsed = JSON.parse(lastLine);
    const entry = parsed.entries?.[0] || parsed;
    const files = await fs.readdir(musicDir);
    const savedFile = files.find((f) => f.startsWith(`${stamp}.`));
    if (!savedFile) {
        const err = new Error(`Track exceeds the ${maxDurationLabel} limit`);
        err.status = 400;
        throw err;
    }

    return {
        id: crypto.randomUUID(),
        title: entry.track || entry.title || resolved.fallbackTitle || 'Untitled Track',
        artist: entry.artist || entry.uploader || entry.channel || 'Stream',
        artworkUrl: resolved.fallbackArt || entry.thumbnail || null,
        audioUrl: `/uploads/music/${savedFile}`,
        durationSec: Math.round(entry.duration || 0),
        addedBy: username,
        sourceType: resolved.sourceType,
    };
}