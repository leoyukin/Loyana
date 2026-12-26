import crypto from 'node:crypto';

const ALLOWED_HOSTS = new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtu.be'
]);

const watchRooms = new Map();

// - Verify if it's the accepted hosts, then split or get the param for the 11 char id
export function parseYoutubeUrl(rawUrl) {
    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch {
        const err = new Error('Invalid url');
        err.status = 400;
        throw err;
    }
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_HOSTS.has(host)) {
        const err = new Error('Enter a valid Youtube URL');
        err.status = 400;
        throw err;
    }

    let videoId;
    const parts = parsed.pathname.split('/').filter(Boolean);

    if (host === 'youtu.be') {
        videoId = parts[0];
    }
    else if (parts[0] === 'watch') {
        videoId = parsed.searchParams.get('v');
    }
    else if (['shorts', 'embed', 'live'].includes(parts[0])) {
        videoId = parts[1];
    }
    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        const err = new Error('Enter a valid Video Id');
        err.status = 400;
        throw err;
    }

    const rawT = parsed.searchParams.get('t') || '0';
    const startSec = Math.max(0, parseInt(rawT.replace(/s$/i, ''), 10) || 0);
    return { videoId, startSec };


}

function getOrCreateWatch(roomId) {
    const numericId = Number(roomId);
    if (!watchRooms.has(numericId)) {
        watchRooms.set(numericId, {
            current: null,
            queue: [],
            playing: false,
            positionSec: 0,
            updatedAt: Date.now(),
            hostId: null,
            hostOnly: false,
        });
    }
    return watchRooms.get(numericId);
}

function getLivePosition(state) {
    if (!state.current) return 0;
    if (!state.playing) return state.positionSec;
    return state.positionSec + (Date.now() - state.updatedAt) / 1000;
}

export function serializeWatchState(roomId) {
    const state = getOrCreateWatch(roomId);
    return {
        roomId: Number(roomId),
        current: state.current,
        queue: state.queue,
        playing: state.playing,
        positionSec: getLivePosition(state),
        hostId: state.hostId,
        hostOnly: Boolean(state.hostOnly),
        updatedAt: Date.now(),
    };
}

export async function fetchYoutubeMeta(videoId) {
    const fallback = {
        title: 'Youtube Video',
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    };

    try {
        const res = await fetch(
            `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
            { signal: AbortSignal.timeout(4000) }
        );
        if (!res.ok) return fallback;
        const data = await res.json();
        return {
            title: data.title || fallback.title,
            thumbnailUrl: data.thumbnail_url || fallback.thumbnailUrl
        }
    } catch {
        return fallback;
    }
}

export async function enqueueVideo(roomId, rawUrl, user) {
    const { videoId, startSec } = parseYoutubeUrl(rawUrl);
    const state = getOrCreateWatch(roomId);
    if (state.queue.length >= 20) {
        const err = new Error('Watch queue is full (max 20 videos)');
        err.status = 400;
        throw err;
    }
    const meta = await fetchYoutubeMeta(videoId);
    const item = {
        id: crypto.randomUUID(),
        videoId,
        title: meta.title,
        thumbnailUrl: meta.thumbnailUrl,
        addedBy: user.username
    };

    if (!state.current) {
        state.current = item;
        state.playing = true;
        state.positionSec = startSec;
        state.updatedAt = Date.now();
        state.hostId = user.id
    }
    else {
        state.queue.push(item);
    }
    return serializeWatchState(roomId);

}

export function applyWatchAction(roomId, userId, payload) {
    const state = getOrCreateWatch(roomId);
    const type = payload?.type;

    if (type === 'toggle_host_lock') {
        if (state.hostId && Number(userId) !== Number(state.hostId)) {
            const err = new Error('Host lock enabled');
            err.status = 403;
            throw err;
        }
        else {
            state.hostOnly = !state.hostOnly;
            return serializeWatchState(roomId);
        }
    }

    if (type !== 'ended') {
        if (state.hostOnly && state.hostId && Number(userId) !== Number(state.hostId)) {
            const err = new Error('Playback controls are locked to the host');
            err.status = 403;
            throw err;
        }
    }

    if (type === 'play') {
        if (state.current) {
            state.positionSec = (typeof payload.positionSec === 'number'
                && Number.isFinite(payload.positionSec)
            ) ? Math.max(0, payload.positionSec) : getLivePosition(state);
            state.playing = true;
            state.updatedAt = Date.now();
        }
    }
    if (type === 'pause') {
        if (state.current) {
            state.positionSec = (typeof payload.positionSec === 'number' &&
                Number.isFinite(payload.positionSec)
            ) ? Math.max(0, payload.positionSec) : getLivePosition(state);
            state.playing = false;
            state.updatedAt = Date.now();
        }
    }
    if (type === 'toggle') {
        if (state.current) {
            state.positionSec = getLivePosition(state);
            state.playing = !state.playing;
            state.updatedAt = Date.now();
        }
    }
    if (type === 'seek') {
        if (state.current && typeof payload.positionSec === 'number' && Number.isFinite(payload.positionSec)) {
            state.positionSec = Math.max(0, payload.positionSec);
            state.updatedAt = Date.now();
        }
    }
    if (type === 'skip') {
        state.current = state.queue.shift() || null;
        state.playing = Boolean(state.current);
        state.positionSec = 0;
        state.updatedAt = Date.now();
        if (!state.current) {
            state.hostId = null;
            state.hostOnly = false;
        }
    }
    if (type === 'ended') {
        if (state.current && state.current.id === payload.itemId) {
            state.current = state.queue.shift() || null;
            state.playing = Boolean(state.current);
            state.positionSec = 0;
            state.updatedAt = Date.now();
            if (!state.current) {
                state.hostId = null;
                state.hostOnly = false;
            }
        }
    }
    if (type === 'remove') {
        state.queue = state.queue.filter((v) => v.id !== payload.itemId);
    }
    return serializeWatchState(roomId);
}

export function clearWatchRoom(roomId) {
    watchRooms.delete(Number(roomId));
}