import { Server } from "socket.io";
import { sessionMiddleware } from "../app.js";
import { getProfileByUsername } from "../services/profile.service.js";
import { getUserById } from "../services/auth.service.js";
import { getStatus } from "../services/presence.service.js";
import * as roomService from '../services/room.service.js';
import { startNeko, stopNeko, getNekoSession } from '../services/neko.service.js';
import { serializeJukebox, applyJukeboxAction, clearRoomJukebox } from "../services/music.service.js";
import * as dmService from '../services/dm.service.js';


const liveRooms = new Map();
let ioInstance = null;

function getOrCreateLiveRoom(roomId) {
    if (!liveRooms.has(roomId)) {
        liveRooms.set(roomId, {
            mode: 'idle',
            controllerId: null,
            users: new Map(),
            obsStreamer: null,
        });
    }
    return liveRooms.get(roomId);
}

function serializeRoomState(roomId) {
    const state = getOrCreateLiveRoom(roomId);
    const activeUsers = Array.from(state.users.values()).map((u) => ({
        ...u,
        status: getStatus(u.id),
    }));
    return {
        roomId,
        mode: state.mode,
        controllerId: state.controllerId,
        activeUsers,
        obsStreamer: state.obsStreamer,
    };
}

function getAllActiveCounts() {
    const counts = {};
    for (const [roomId, state] of liveRooms.entries()) {
        counts[roomId] = state.users.size;
    }
    return counts;
}

export function initSocketServer(httpServer) {
    const io = new Server(httpServer, {
        cors: {
            origin: true,
            credentials: true,
        },
    });

    ioInstance = io;
    io.engine.use(sessionMiddleware);

    io.on('connection', async (socket) => {
        const userId = socket.request.session?.userId;
        if (!userId) {
            socket.disconnect(true);
            return;
        }

        const user = await getUserById(userId);
        if (!user) {
            socket.disconnect(true);
            return;
        }

        const profile = await getProfileByUsername(user.username);
        let currentRoomId = null;

        socket.join(`user:${user.id}`);
        socket.emit('rooms:counts', getAllActiveCounts());

        function leaveCurrentRoom() {
            if (!currentRoomId) return;
            const roomId = currentRoomId;
            currentRoomId = null;
            socket.leave(`room:${roomId}`);
            socket.to(`room:${roomId}`).emit('voice:peer-left', { userId: user.id });
            socket.to(`room:${roomId}`).emit('stream:peer-left', { userId: user.id });
            const state = liveRooms.get(roomId);
            if (state) {
                state.users.delete(user.id);
                if (state.controllerId === user.id) {
                    state.controllerId = null;
                }
                if (state.mode === 'stream') {
                    const anyStreaming = Array.from(state.users.values()).some((u) => u.streaming);
                    if (!anyStreaming) {
                        state.mode = 'idle';
                        for (const u of state.users.values()) {
                            u.activity = 'in lounge';
                        }
                    }
                }
                if (state.users.size === 0) {
                    clearRoomJukebox(roomId).catch(() => { })
                    if (state.mode === 'neko') {
                        stopNeko(roomId).catch((err) => console.error('stopNeko failed:', err));
                    }
                    if (state.mode !== 'obs') {
                        state.mode = 'idle';
                    }
                    state.controllerId = null;
                }
                io.to(`room:${roomId}`).emit('room:state', serializeRoomState(roomId));
            }
            io.emit('rooms:counts', getAllActiveCounts());
        }

        socket.on('room:join', async ({ roomId }) => {
            try {
                const numericRoomId = Number(roomId);
                await roomService.verifyRoomMember(user.id, numericRoomId);

                if (currentRoomId && currentRoomId !== numericRoomId) {
                    leaveCurrentRoom();
                }
                currentRoomId = numericRoomId;
                socket.join(`room:${numericRoomId}`);

                const state = getOrCreateLiveRoom(numericRoomId);
                state.users.set(user.id, {
                    id: user.id,
                    username: user.username,
                    role: user.role,
                    displayName: profile?.displayName || user.username,
                    bio: profile?.bio || '',
                    avatarUrl: profile?.avatarUrl || null,
                    bannerUrl: profile?.bannerUrl || null,
                    activity: state.mode === 'obs' ? (state.obsStreamer?.userId === user.id ? 'obs streaming' : 'watching stream') : 'in lounge',
                    streaming: false,
                });
                const otherIds = Array.from(state.users.keys()).filter((id) => id !== user.id);
                socket.emit('voice:peers', { roomId: numericRoomId, peerIds: otherIds });

                io.to(`room:${numericRoomId}`).emit('room:state', serializeRoomState(numericRoomId));
                socket.emit('music:state', serializeJukebox(numericRoomId));
                io.emit('rooms:counts', getAllActiveCounts());

                const anyoneStreaming = Array.from(state.users.values()).some(
                    (u) => u.id !== user.id && u.streaming
                );
                if (anyoneStreaming) {
                    socket.to(`room:${numericRoomId}`).emit('stream:viewer-joined', {
                        viewerId: user.id,
                    });
                }
                const nekoSession = getNekoSession(numericRoomId);
                if (state.mode === 'neko' && nekoSession) {
                    socket.emit('neko:ready', {
                        roomId: numericRoomId,
                        password: nekoSession.password,
                    });
                }
            } catch (err) {
                socket.emit('room:error', { error: err.message });
            }
        });

        socket.on('room:sync_presence', () => {
            if (currentRoomId) {
                io.to(`room:${currentRoomId}`).emit('room:state', serializeRoomState(currentRoomId));
            }
        });

        socket.on('voice:signal', ({ roomId, data }) => {
            const numericRoomId = Number(roomId);
            if (currentRoomId !== numericRoomId) return;
            if (!data || typeof data !== 'object') return;

            const safeData = {};
            if (data.description) safeData.description = data.description;
            if (data.candidate) safeData.candidate = data.candidate;
            if (!safeData.description && !safeData.candidate) return;

            socket.to(`room:${numericRoomId}`).emit('voice:signal', {
                from: user.id,
                data: safeData,
            });
        });

        socket.on('voice:speaking', ({ roomId, speaking }) => {
            const numericRoomId = Number(roomId);
            if (currentRoomId !== numericRoomId) return;
            socket.to(`room:${numericRoomId}`).emit('voice:speaking', {
                userId: user.id,
                speaking: Boolean(speaking),
            });
        });

        socket.on('stream:signal', ({ roomId, data }) => {
            const numericRoomId = Number(roomId);
            if (currentRoomId !== numericRoomId) return;
            if (!data || typeof data !== 'object') return;

            const safeData = {};
            if (data.description) safeData.description = data.description;
            if (data.candidate) safeData.candidate = data.candidate;
            if (data.stopped) safeData.stopped = true;
            if (!safeData.description && !safeData.candidate && !safeData.stopped) return;
            if (data.target === 'outbound' || data.target === 'inbound') safeData.target = data.target;

            socket.to(`room:${numericRoomId}`).emit('stream:signal', {
                from: user.id,
                data: safeData,
            });

        });

        socket.on('room:leave', () => {
            leaveCurrentRoom();
        });

        socket.on('room:set_mode', async ({ roomId, mode }) => {
            const numericRoomId = Number(roomId);
            if (currentRoomId !== numericRoomId) return;
            const state = getOrCreateLiveRoom(numericRoomId);
            if (mode === 'neko' && user.role !== 'admin' && user.role !== 'trusted') {
                socket.emit('room:error', { error: 'Only Admin and Trusted roles can start Neko' });
                return;
            }
            if (mode === 'neko' && (state.mode === 'stream' || state.mode === 'obs')) {
                socket.emit('room:error', { error: 'Stop active streams before starting Neko' });
                return;
            }
            if (mode === 'neko') {
                io.to(`room:${numericRoomId}`).emit('room:notice', {
                    message: 'Starting virtual browser...',
                });
                try {
                    const result = await startNeko(numericRoomId, user.id);
                    if (!result.ok) {
                        socket.emit('room:error', { error: 'Neko is busy in another room' });
                        return;
                    }
                    state.mode = 'neko';
                    state.controllerId = user.id;
                    for (const u of state.users.values()) {
                        u.streaming = false;
                        u.activity = u.id === state.controllerId ? 'neko control' : 'watching stream';
                    }
                    io.to(`room:${numericRoomId}`).emit('room:state', serializeRoomState(numericRoomId));
                    io.to(`room:${numericRoomId}`).emit('neko:ready', {
                        roomId: numericRoomId,
                        password: result.password,
                    });
                    console.log(`[neko] ready in room ${numericRoomId}`);
                } catch (err) {
                    console.error('startNeko failed:', err);
                    socket.emit('room:error', { error: 'Failed to start Neko container' });
                }
                return;
            }
            if (state.mode === 'neko') {
                stopNeko(numericRoomId).catch((err) => console.error('stopNeko failed:', err));
            }
            state.mode = mode;
            state.controllerId = null;
            for (const u of state.users.values()) {
                u.streaming = false;
                u.activity = 'in lounge';
            }
            io.to(`room:${numericRoomId}`).emit('room:state', serializeRoomState(numericRoomId));
        });
        socket.on('room:toggle_stream', ({ roomId, streaming, streamLabel }) => {
            const numericRoomId = Number(roomId);
            if (currentRoomId !== numericRoomId) return;
            const state = getOrCreateLiveRoom(numericRoomId);
            if (state.mode === 'neko') {
                socket.emit('room:error', { error: 'Stop Neko before starting a screen stream' });
                return;
            }
            if (state.mode === 'neko' || state.mode === 'obs') {
                socket.emit('room:error', { error: 'Stop Neko or OBS stream before starting a screen stream' });
                return;
            }
            const me = state.users.get(user.id);
            if (!me) return;
            me.streaming = typeof streaming === 'boolean' ? streaming : !me.streaming;
            me.streamLabel = me.streaming ? (streamLabel || 'Screen Share') : '';
            const anyStreaming = Array.from(state.users.values()).some((u) => u.streaming);
            state.mode = anyStreaming ? 'stream' : 'idle';
            state.controllerId = null;
            for (const u of state.users.values()) {
                if (!anyStreaming) {
                    u.activity = 'in lounge';
                } else {
                    u.activity = u.streaming ? 'streaming' : 'watching stream';
                }
            }
            io.to(`room:${numericRoomId}`).emit('room:state', serializeRoomState(numericRoomId));
        });

        socket.on('room:take_control', ({ roomId }) => {
            const numericRoomId = Number(roomId);
            if (currentRoomId !== numericRoomId) return;

            const state = getOrCreateLiveRoom(numericRoomId);
            if (state.mode !== 'neko') return;

            state.controllerId = user.id;
            for (const u of state.users.values()) {
                u.activity = u.id === user.id ? 'neko control' : 'watching stream';
            }

            io.to(`room:${numericRoomId}`).emit('room:state', serializeRoomState(numericRoomId));
            io.to(`room:${numericRoomId}`).emit('room:notice', {
                message: `@${user.username} took virtual browser control`,
            });
        });

        socket.on('neko:cursor', ({ roomId, x, y }) => {
            const numericRoomId = Number(roomId);
            if (currentRoomId !== numericRoomId) return;
            socket.to(`room:${numericRoomId}`).emit('neko:cursor', {
                userId: user.id,
                username: user.username,
                x,
                y,
            });
        });

        socket.on('chat:send', async ({ roomId, content, stickerUrl }) => {
            try {
                const numericRoomId = Number(roomId);
                const savedMessage = await roomService.createRoomMessage(user.id, numericRoomId, {
                    content,
                    stickerUrl,
                });
                io.to(`room:${numericRoomId}`).emit('chat:message', savedMessage);
                if (savedMessage.streakChanged) {
                    io.to(`room:${numericRoomId}`).emit('room:updated', {
                        id: numericRoomId,
                        streakCount: savedMessage.streakCount,
                    });
                }
            } catch (err) {
                socket.emit('room:error', { error: err.message });
            }
        });

        socket.on('chat:react', async ({ messageId, emoji }) => {
            try {
                const result = await roomService.toggleMessageReaction(user.id, Number(messageId), emoji);
                io.to(`room:${result.roomId}`).emit('chat:reactions', result);
            } catch (err) {
                socket.emit('room:error', { error: err.message });
            }
        });

        socket.on('chat:typing', ({ roomId, typing }) => {
            const numericRoomId = Number(roomId);
            if (currentRoomId !== numericRoomId) return;
            socket.to(`room:${numericRoomId}`).emit('chat:typing', {
                roomId: numericRoomId,
                userId: user.id,
                username: user.username,
                typing: Boolean(typing),
            });
        });

        socket.on('chat:delete', async ({ messageId }) => {
            try {
                const deleted = await roomService.softDeleteMessage(user.id, Number(messageId));
                io.to(`room:${deleted.roomId}`).emit('chat:message_deleted', deleted);
            } catch (err) {
                socket.emit('room:error', { error: err.message });
            }
        });

        socket.on('dm:typing', ({ friendId, typing }) => {
            const targetId = Number(friendId);
            if (!targetId || targetId === user.id) return;
            io.to(`user:${targetId}`).emit('dm:typing', {
                userId: user.id,
                username: user.username,
                typing: Boolean(typing),
            });
        });

        socket.on('dm:send', async ({ recipientId, content, stickerUrl }) => {
            try {
                const targetId = Number(recipientId);
                const savedMessage = await dmService.createDirectMessage(user.id, targetId, {
                    content,
                    stickerUrl,
                });
                emitToUsers([user.id, targetId], 'dm:message', savedMessage);
            } catch (err) {
                socket.emit('dm:error', { error: err.message });
            }
        });

        socket.on('dm:delete', async ({ messageId }) => {
            try {
                const deleted = await dmService.softDeleteDirectMessage(user.id, Number(messageId));
                emitToUsers([deleted.senderId, deleted.recipientId], 'dm:message_deleted', deleted);
            } catch (err) {
                socket.emit('dm:error', { error: err.message });
            }
        });

        socket.on('dm:read', async ({ friendId }) => {
            try {
                const targetId = Number(friendId);
                await dmService.markThreadRead(user.id, targetId);
                emitToUsers([user.id], 'dm:thread_read', { friendId: targetId });
            } catch {
                // 
            }
        });

        socket.on('music:action', async ({ roomId, ...payload }) => {
            const numericRoomId = Number(roomId);
            if (currentRoomId !== numericRoomId) return;
            try {
                const jukebox = await applyJukeboxAction(numericRoomId, payload);
                io.to(`room:${numericRoomId}`).emit('music:state', jukebox);
            } catch (err) {
                socket.emit('room:error', { error: err.message });
            }
        })

        socket.on('disconnect', () => {
            leaveCurrentRoom();
        });
    });
    return io;
}

export function resetRoomFromNeko(roomId) {
    const state = liveRooms.get(Number(roomId));
    if (!state || state.mode !== 'neko') return;
    state.mode = 'idle';
    state.controllerId = null;
    for (const u of state.users.values()) {
        u.activity = 'in lounge';
    }
    if (ioInstance) {
        ioInstance.to(`room:${roomId}`).emit('room:state', serializeRoomState(Number(roomId)));
        ioInstance.to(`room:${roomId}`).emit('room:notice', {
            message: 'Virtual browser was stopped by an admin',
        });
    }
}

export function emitToRoom(roomId, event, payload) {
    if (ioInstance) {
        ioInstance.to(`room:${Number(roomId)}`).emit(event, payload);
    }
}

export function emitToUsers(userIds, event, payload) {
    if (!ioInstance) return;
    for (const id of new Set(userIds.map(Number))) {
        ioInstance.to(`user:${id}`).emit(event, payload);
    }
}

export function canRoomStartObs(roomId) {
    const state = liveRooms.get(Number(roomId));
    return !state || (state.mode !== 'neko' && state.mode !== 'stream');
}

export function setRoomObsLive(roomId, publisher) {
    const numericId = Number(roomId);
    const state = getOrCreateLiveRoom(numericId);
    state.mode = 'obs';
    state.obsStreamer = publisher;
    state.controllerId = null;
    for (const u of state.users.values()) {
        u.streaming = false;
        u.activity = u.id === publisher.userId ? 'obs streaming' : 'watching stream';

    }
    emitToRoom(numericId, 'room:state', serializeRoomState(numericId));
    emitToRoom(numericId, 'room:notice', { message: `@${publisher.username} went live via OBS` });
}

export function broadcastUserThought(userId, thoughtText) {
    if (!ioInstance) return;
    const targetId = Number(userId);
    for (const [roomId, state] of liveRooms.entries()) {
        const entry = state.users.get(targetId);
        if (entry) {
            entry.thoughtText = thoughtText || null;
        }
        ioInstance.to(`room:${roomId}`).emit('profile:thought', {
            userId: targetId,
            thoughtText: thoughtText || null,
        });
    }
}

export function syncUserPresenceInRooms(userId) {
    if (!ioInstance) return;
    const targetId = Number(userId);
    for (const [roomId, state] of liveRooms.entries()) {
        if (state.users.has(targetId)) {
            ioInstance.to(`room:${roomId}`).emit('room:state', serializeRoomState(roomId));
        }
    }
}

export function clearRoomObsLive(roomId) {
    const numericId = Number(roomId);
    const state = liveRooms.get(numericId);
    if (!state || state.mode !== 'obs') return;
    state.mode = 'idle';
    state.obsStreamer = null;
    for (const u of state.users.values()) {
        u.activity = 'in lounge';
    }

    emitToRoom(numericId, 'room:state', serializeRoomState(numericId));
}