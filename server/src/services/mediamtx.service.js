import { verifyRoomMember, verifyRoomStreamKey } from "./room.service.js";
import { canRoomStartObs, setRoomObsLive, clearRoomObsLive } from "../socket/index.js";

const activeObs = new Map();
let pollTimer = null;

async function pollMediaMtxPaths() {
    try {
        const res = await fetch('http://127.0.0.1:9997/v3/paths/list');
        const data = await res.json();
        const items = data.items || [];

        for (const [roomId, entry] of activeObs.entries()) {
            const item = items.find((p) => p.name === `room_${roomId}`);
            if (item?.ready && !entry.readySeen) {
                entry.readySeen = true;
                setRoomObsLive(roomId, entry.publisher);
            } else if (entry.readySeen && !item?.ready) {
                activeObs.delete(roomId);
                clearRoomObsLive(roomId);
            } else if (!entry.readySeen && Date.now() - entry.authedAt > 15000) {
                activeObs.delete(roomId);
            }
        }
    } catch {
        //
    } finally {
        if (activeObs.size === 0 && pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
    }

}

export async function handleMediaMtxAuth(body) {
    const match = /^room_(\d+)$/.exec(body?.path || '');
    if (!match) {
        return {
            ok: false,
            status: 401,
        }
    }
    const roomId = Number(match[1]);
    if (body?.action === 'read') {
        return { ok: true, status: 200 };
    }
    if (body?.action === 'publish') {
        const queryKey = new URLSearchParams(body?.query || '').get('key');
        const candidateKey = body?.token || body?.password || queryKey;
        if (!canRoomStartObs(roomId)) {
            return {
                ok: false,
                status: 409,
            }
        }

        const publisher = await verifyRoomStreamKey(roomId, candidateKey);
        if (!publisher) {
            return {
                ok: false,
                status: 401,
            }
        }
        activeObs.set(roomId, { publisher, readySeen: false, authedAt: Date.now() });
        if (!pollTimer) {
            pollTimer = setInterval(pollMediaMtxPaths, 1500);
        }
        return {
            ok: true,
            status: 200,
        }
    }
    return {
        ok: false,
        status: 401,
    }

}