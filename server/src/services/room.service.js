import fs from 'fs/promises';
import path from 'path';
import db from '../db/index.js';
import crypto from 'node:crypto';
import { getStatus } from './presence.service.js';
const uploadDir = path.resolve('uploads');

function generateStreamKey() {
    return crypto.randomBytes(16).toString('hex');
}

function getDayStrings() {
    const now = Date.now();
    return {
        today: new Date(now).toISOString().slice(0, 10),
        yesterday: new Date(now - 86400000).toISOString().slice(0, 10),
    };
}

function getEffectiveStreak(room) {
    const { today, yesterday } = getDayStrings();
    if (room.streak_last_day === today || room.streak_last_day === yesterday) {
        return room.streak_count || 0;
    }
    return 0;
}

async function deleteOldUpload(fileUrl) {
    if (!fileUrl) return;
    const filename = path.basename(fileUrl);
    try {
        await fs.unlink(path.join(uploadDir, filename));
    } catch {

    }
}


// - Verifies if the streak is ongoing today and increments upon two senders
export async function bumpRoomStreak(roomId) {
    const room = await db('rooms').where({ id: roomId }).whereNull('deleted_at').first();
    const { today, yesterday } = getDayStrings();
    if (!room) return null;

    if (room.streak_last_day === today) {
        return {
            streakCount: room.streak_count,
            changed: false
        };
    }

    const startOfToday = `${today} 00:00:00`;

    // - Requires two senders where the msg isn't deleted and distinct(msg not by the same person)
    const todaysSenders = await db('messages').where({ room_id: roomId, }).andWhere('created_at', '>=', startOfToday).whereNull('deleted_at').distinct('sender_id');

    if (todaysSenders.length < 2) {
        return {
            streakCount: getEffectiveStreak(room),
            changed: false,
        }
    }
    // - Bumps if it's the next day
    const nextCount = room.streak_last_day === yesterday ? (room.streak_count || 0) + 1 : 1;

    await db('rooms').where({ id: roomId }).update({
        streak_count: nextCount,
        streak_last_day: today
    });


    return {
        streakCount: nextCount,
        changed: true,
    }

}

// - Checks if it's saved // sent, if not delete it
// = Without the check, it leaves a broken image
async function deleteUploadIfUnused(fileUrl) {
    if (!fileUrl) return;
    const [inStickers, inMessages, inDms] = await Promise.all([
        db('stickers').where({ file_url: fileUrl }).first(),
        db('messages').where({ sticker_url: fileUrl }).first(),
        db('direct_messages').where({ sticker_url: fileUrl }).first(),
    ]);
    if (!inStickers && !inMessages && !inDms) {
        await deleteOldUpload(fileUrl);
    }

}

async function purgeExpiredGhostMessages() {
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    await db('messages')
        .whereNotNull('deleted_at')
        .andWhere('deleted_at', '<=', threeHoursAgo)
        .del();

}

export async function verifyRoomMember(userId, roomId) {
    const member = await db('room_members')
        .join('rooms', 'room_members.room_id', 'rooms.id')
        .where({ room_id: roomId, user_id: userId, status: 'accepted' })
        .whereNull('rooms.deleted_at')
        .select('room_members.*')
        .first();
    if (!member) {
        const err = new Error('You do not have access to this room');
        err.status = 403;
        throw err;
    }
    return member;
}


export async function listUserRooms(userId) {
    await purgeExpiredDeletedRooms();
    const memberRows = await db('room_members')
        .where({ user_id: userId, status: 'accepted' });
    if (memberRows.length === 0) return [];
    const roomIds = memberRows.map((r) => r.room_id);
    const rooms = await db('rooms')
        .whereIn('id', roomIds)
        .whereNull('deleted_at')
        .orderBy('created_at', 'asc');
    const allMembers = await db('room_members')
        .join('users', 'room_members.user_id', 'users.id')
        .join('profiles', 'users.id', 'profiles.user_id')
        .whereIn('room_members.room_id', roomIds)
        .andWhere('room_members.status', 'accepted')
        .select(
            'room_members.room_id as roomId',
            'users.id',
            'users.username',
            'users.role',
            'profiles.display_name as displayName',
            'profiles.bio',
            'profiles.avatar_url as avatarUrl',
            'profiles.banner_url as bannerUrl',
            'profiles.thought_text as thoughtText',
        );
    return rooms.map((room) => {
        const members = allMembers
            .filter((m) => m.roomId === room.id)
            .map((m) => ({ ...m, status: getStatus(m.id) }));
        const myMember = memberRows.find((m) => m.room_id === room.id);
        return {
            id: room.id,
            name: room.name,
            ownerId: room.owner_id,
            avatarUrl: room.avatar_url,
            bannerUrl: room.banner_url,
            bgUrl: room.bg_url,
            bgBlur: typeof room.bg_blur === 'number' ? room.bg_blur : 10,
            streamKey: myMember?.stream_key || null,
            createdAt: room.created_at,
            streakCount: getEffectiveStreak(room),
            members,
        };
    });
}
export async function createRoom(ownerId, { name, avatarUrl, bannerUrl }) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName || cleanName.length > 20) {
        if (avatarUrl) await deleteOldUpload(avatarUrl);
        if (bannerUrl) await deleteOldUpload(bannerUrl);
        const err = new Error('Room name must be between 1 and 20 characters');
        err.status = 400;
        throw err;
    }

    const [existingRooms, owner] = await Promise.all([
        listUserRooms(ownerId),
        db('users').where({ id: ownerId }).select('role').first(),
    ]);
    if (owner?.role !== 'admin' && existingRooms.length >= 2) {
        if (avatarUrl) await deleteOldUpload(avatarUrl);
        if (bannerUrl) await deleteOldUpload(bannerUrl);
        const err = new Error('Room limit reached (max 2 rooms)');
        err.status = 400;
        throw err;
    }
    const [{ id: roomId }] = await db('rooms').insert({
        name: cleanName,
        owner_id: ownerId,
        avatar_url: avatarUrl || null,
        banner_url: bannerUrl || null,
    }).returning('id');

    await db('room_members').insert({
        room_id: roomId,
        user_id: ownerId,
        stream_key: generateStreamKey(),
        status: 'accepted',
    });
    const rooms = await listUserRooms(ownerId);
    return rooms.find((r) => r.id === roomId);
}
export async function deleteRoom(userId, roomId) {
    const room = await db('rooms').where({ id: roomId }).whereNull('deleted_at').first();
    if (!room) {
        const err = new Error('Room not found');
        err.status = 404;
        throw err;
    }
    if (room.owner_id !== userId) {
        const err = new Error('Only the room creator can delete this room');
        err.status = 403;
        throw err;
    }
    await db('rooms')
        .where({ id: roomId })
        .update({ deleted_at: new Date().toISOString() });
    return { deleted: true };
}

export async function updateRoomBackground(userId, roomId, bgUrl) {
    try {
        await verifyRoomMember(userId, roomId);
    } catch (err) {
        await deleteOldUpload(bgUrl)
        err.status = 403;
        throw err;
    }
    const room = await db('rooms').where({ id: roomId }).first();
    if (room.bg_url) {
        await deleteOldUpload(room.bg_url);
    }
    await db('rooms').where({ id: roomId }).update({ bg_url: bgUrl });
    return {
        roomId,
        bgUrl
    }


}
export async function clearRoomBackground(userId, roomId) {
    await verifyRoomMember(userId, roomId);
    const room = await db('rooms').where({ id: roomId }).first();
    if (room.bg_url) {
        await deleteOldUpload(room.bg_url);
    }
    await db('rooms').where({ id: roomId }).update({ bg_url: null });
    return {
        roomId,
        bgUrl: null
    }

}

export async function inviteFriendToRoom(ownerId, roomId, rawUsername) {
    const room = await db('rooms').where({ id: roomId }).whereNull('deleted_at').first();
    if (!room) {
        const err = new Error('Room not found');
        err.status = 404;
        throw err;
    }
    if (room.owner_id !== ownerId) {
        const err = new Error('Only the room creator can invite someone');
        err.status = 403;
        throw err;
    }
    const cleanUsername = typeof rawUsername === 'string'
        ? rawUsername.trim().replace(/^@/, '')
        : '';
    const targetUser = await db('users')
        .whereRaw('LOWER(username) = LOWER(?)', [cleanUsername])
        .first();
    if (!targetUser) {
        const err = new Error(`User "@${cleanUsername}" does not exist`);
        err.status = 404;
        throw err;
    }

    const currentMembers = await db('room_members').where({ room_id: roomId });
    if (currentMembers.some((m) => m.user_id === targetUser.id)) {
        const err = new Error(`@${targetUser.username} is already invited or in this room`);
        err.status = 409;
        throw err;
    }
    if (currentMembers.length >= 2) {
        const err = new Error('Room is full (limited to 2 people)');
        err.status = 400;
        throw err;
    }
    const [{ id: inviteId }] = await db('room_members').insert({
        room_id: roomId,
        user_id: targetUser.id,
        status: 'pending',
    }).returning('id');
    return {
        inviteId,
        roomName: room.name,
        recipientUsername: targetUser.username,
    };
}
export async function getPendingRoomInvites(userId) {
    return db('room_members')
        .join('rooms', 'room_members.room_id', 'rooms.id')
        .join('users', 'rooms.owner_id', 'users.id')
        .join('profiles', 'users.id', 'profiles.user_id')
        .where('room_members.user_id', userId)
        .andWhere('room_members.status', 'pending')
        .whereNull('rooms.deleted_at')
        .orderBy('room_members.created_at', 'desc')
        .select(
            'room_members.id as inviteId',
            'room_members.created_at as createdAt',
            'rooms.id as roomId',
            'rooms.name as roomName',
            'rooms.avatar_url as roomAvatarUrl',
            'users.username as inviterUsername',
            'profiles.display_name as inviterDisplayName',
            'profiles.avatar_url as inviterAvatarUrl'
        );
}
export async function respondToRoomInvite(userId, inviteId, action) {
    const invite = await db('room_members').where({ id: inviteId }).first();
    if (!invite || invite.user_id !== userId || invite.status !== 'pending') {
        const err = new Error('Room invite not found');
        err.status = 404;
        throw err;
    }
    if (action === 'accept') {
        const [existingRooms, user] = await Promise.all([
            listUserRooms(userId),
            db('users').where({ id: userId }).select('role').first(),
        ]);
        if (user?.role !== 'admin' && existingRooms.length >= 2) {
            const err = new Error('You already have the maximum of 2 rooms');
            err.status = 400;
            throw err;
        }
        await db('room_members')
            .where({ id: inviteId })
            .update({ status: 'accepted', stream_key: generateStreamKey() });
        return { status: 'accepted' };
    }
    await db('room_members').where({ id: inviteId }).del();
    return { status: 'rejected' };
}
export async function getRoomMessages(userId, roomId) {
    await purgeExpiredGhostMessages();
    await verifyRoomMember(userId, roomId);
    const messages = await db('messages')
        .join('users', 'messages.sender_id', 'users.id')
        .join('profiles', 'users.id', 'profiles.user_id')
        .where('messages.room_id', roomId)
        .orderBy('messages.created_at', 'asc')
        .select(
            'messages.id',
            'messages.room_id as roomId',
            'messages.sender_id as senderId',
            'messages.content',
            'messages.sticker_url as stickerUrl',
            'messages.created_at as createdAt',
            'messages.deleted_at as deletedAt',
            'messages.image_url as imageUrl',
            'users.username',
            'profiles.display_name as displayName',
            'profiles.avatar_url as avatarUrl'
        );

    if (messages.length === 0) return [];
    const ids = messages.map((m) => m.id);
    const reactionRows = await db('message_reactions')
        .whereIn('message_id', ids)
        .select('message_id as messageId', 'emoji', 'user_id as userId');

    const byMsg = new Map();
    for (const r of reactionRows) {
        if (!byMsg.has(r.messageId)) byMsg.set(r.messageId, []);
        byMsg.get(r.messageId).push({ emoji: r.emoji, userId: r.userId });
    }

    return messages.map((m) => ({
        ...m,
        reactions: byMsg.get(m.id) || [],
    }));
}
export async function createRoomMessage(userId, roomId, { content, stickerUrl, imageUrl }) {
    await purgeExpiredGhostMessages();
    try {
        await verifyRoomMember(userId, roomId);
    } catch (err) {
        await deleteOldUpload(imageUrl);
        throw err;
    }
    const cleanContent = typeof content === 'string' ? content.trim() : '';
    if (!cleanContent && !stickerUrl && !imageUrl) {
        const err = new Error('Message cannot be empty');
        err.status = 400;
        throw err;
    }
    const [{ id: messageId }] = await db('messages').insert({
        room_id: roomId,
        sender_id: userId,
        content: cleanContent || null,
        sticker_url: stickerUrl || null,
        image_url: imageUrl || null
    }).returning('id');

    const streak = await bumpRoomStreak(roomId);

    const saved = await db('messages')
        .join('users', 'messages.sender_id', 'users.id')
        .join('profiles', 'users.id', 'profiles.user_id')
        .where('messages.id', messageId)
        .select(
            'messages.id',
            'messages.room_id as roomId',
            'messages.sender_id as senderId',
            'messages.content',
            'messages.sticker_url as stickerUrl',
            'messages.created_at as createdAt',
            'messages.deleted_at as deletedAt',
            'messages.image_url as imageUrl',
            'users.username',
            'profiles.display_name as displayName',
            'profiles.avatar_url as avatarUrl'
        )
        .first();
    return {
        ...saved,
        reactions: [],
        streakCount: streak?.streakCount ?? 0,
        streakChanged: Boolean(streak?.changed),
    };
}
export async function resetRoomStreamKey(userId, roomId) {
    await verifyRoomMember(userId, roomId);

    const streamKey = generateStreamKey();
    await db('room_members').where({ room_id: roomId, user_id: userId, status: 'accepted' }).update({ stream_key: streamKey });
    return {
        roomId,
        streamKey
    }

}

export async function toggleMessageReaction(userId, messageId, rawEmoji) {
    const emoji = typeof rawEmoji === 'string' ? rawEmoji.trim() : '';
    const msg = await db('messages').where({ id: messageId }).whereNull('deleted_at').first();

    if (!msg) {
        const err = new Error('Message missing');
        err.status = 404;
        throw err;
    }
    if (!emoji || emoji.length > 16) {
        const err = new Error('Emoji invalid');
        err.status = 400;
        throw err;
    }

    await verifyRoomMember(userId, msg.room_id);
    const reaction = await db('message_reactions').where({
        message_id: messageId,
        user_id: userId,
        emoji
    }).first();

    if (reaction) {
        await db('message_reactions').where({
            message_id: messageId,
            user_id: userId,
            emoji
        }).del();
    } else {

        await db('message_reactions').insert({
            message_id: messageId,
            user_id: userId,
            emoji
        });
    }

    const reactions = await db('message_reactions')
        .where({ message_id: messageId })
        .select('emoji', 'user_id as userId');

    return {
        roomId: msg.room_id,
        messageId,
        reactions
    }
}

export async function verifyRoomStreamKey(roomId, candidateKey) {
    if (!roomId || typeof candidateKey !== 'string' || !candidateKey) return null;
    const match = await db('room_members')
        .join('rooms', 'room_members.room_id', 'rooms.id')
        .join('users', 'room_members.user_id', 'users.id')
        .where({ 'room_members.room_id': roomId, 'room_members.stream_key': candidateKey, 'room_members.status': 'accepted' })
        .whereNull('rooms.deleted_at')
        .select('users.id as userId', 'users.username')
        .first()
    return match || null;
}

export async function softDeleteMessage(userId, messageId) {
    const msg = await db('messages').where({ id: messageId }).first();
    if (!msg) {
        const err = new Error('Message not found');
        err.status = 404;
        throw err;
    }
    if (msg.sender_id !== userId) {
        const err = new Error('You can only delete your own messages');
        err.status = 403;
        throw err;
    }

    const deletedAt = new Date().toISOString();
    const oldStickerUrl = msg.sticker_url;
    const oldImageUrl = msg.image_url;

    await db('messages')
        .where({ id: messageId })
        .update({
            content: null,
            sticker_url: null,
            image_url: null,
            deleted_at: deletedAt,
        });

    await deleteUploadIfUnused(oldStickerUrl);
    await deleteOldUpload(oldImageUrl);

    return {
        id: msg.id,
        roomId: msg.room_id,
        deletedAt,
    }

}

export async function purgeExpiredDeletedRooms() {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const expired = await db('rooms')
        .whereNotNull('deleted_at')
        .andWhere('deleted_at', '<=', oneHourAgo);

    for (const room of expired) {
        const query = await db('messages').where({ room_id: room.id }).whereNotNull('image_url').select('image_url');
        for (const m of query) {
            await deleteOldUpload(m.image_url);
        }
        await deleteOldUpload(room.avatar_url);
        await deleteOldUpload(room.banner_url);
        await deleteOldUpload(room.bg_url)
    }
    if (expired.length > 0) {
        await db('rooms').whereIn('id', expired.map((r) => r.id)).del();
    }

}

export async function listUserStickers(userId) {
    return db('stickers')
        .where({ user_id: userId })
        .orderBy('created_at', 'desc')
        .select('id', 'file_url as fileUrl', 'created_at as createdAt');
}
export async function addSticker(userId, fileUrl) {
    const current = await listUserStickers(userId);
    if (current.length >= 10) {
        await deleteOldUpload(fileUrl);
        const err = new Error('Sticker limit reached (max 10 stickers)');
        err.status = 400;
        throw err;
    }
    const [{ id }] = await db('stickers').insert({
        user_id: userId,
        file_url: fileUrl,
    }).returning('id');
    return db('stickers')
        .where({ id })
        .select('id', 'file_url as fileUrl', 'created_at as createdAt')
        .first();
}
export async function deleteSticker(userId, stickerId) {
    const sticker = await db('stickers')
        .where({ id: stickerId, user_id: userId })
        .first();
    if (!sticker) {
        const err = new Error('Sticker not found');
        err.status = 404;
        throw err;
    }
    await db('stickers').where({ id: stickerId }).del();
    await deleteUploadIfUnused(sticker.file_url);
    return { deleted: true };
}

export async function updateRoomDetails(userId, roomId, { name, avatarUrl, bannerUrl, bgBlur }) {
    const room = await db('rooms').where({ id: roomId }).whereNull('deleted_at').first();

    if (!room) {
        await deleteOldUpload(avatarUrl);
        await deleteOldUpload(bannerUrl);
        const err = new Error('Room not found');
        err.status = 404;
        throw err;
    }
    if (room.owner_id !== userId) {
        await deleteOldUpload(avatarUrl);
        await deleteOldUpload(bannerUrl);
        const err = new Error('Only the room creator can edit this room');
        err.status = 403;
        throw err;
    }
    if (name !== undefined) {
        const cleanName = name.trim();
        if (!cleanName || cleanName.length > 20) {
            await deleteOldUpload(avatarUrl);
            await deleteOldUpload(bannerUrl);
            const err = new Error('Room name is longer than 20 characters');
            err.status = 400;
            throw err;
        }
    }
    const updates = {}

    if (name !== undefined) updates.name = name.trim();
    if (avatarUrl !== undefined) updates.avatar_url = avatarUrl;
    if (bannerUrl !== undefined) updates.banner_url = bannerUrl;
    if (bgBlur !== undefined) {
        const parsedBlur = Number(bgBlur);
        if (!Number.isFinite(parsedBlur)) {
            await deleteOldUpload(avatarUrl);
            await deleteOldUpload(bannerUrl);
            const err = new Error('Blur level must be a number between 0 and 24');
            err.status = 400;
            throw err;
        }
        updates.bg_blur = Math.min(24, Math.max(0, Math.round(parsedBlur)));
    }
    if (Object.keys(updates).length > 0) {
        await db('rooms').where({ id: roomId }).update(updates);
    }

    if (avatarUrl && room.avatar_url && room.avatar_url !== avatarUrl) {
        await deleteOldUpload(room.avatar_url);
    }
    if (bannerUrl && room.banner_url && room.banner_url !== bannerUrl) {
        await deleteOldUpload(room.banner_url);
    }

    const updated = await db('rooms').where({ id: roomId }).first();
    return {
        id: updated.id,
        name: updated.name,
        ownerId: updated.owner_id,
        avatarUrl: updated.avatar_url,
        bannerUrl: updated.banner_url,
        bgUrl: updated.bg_url,
        bgBlur: typeof updated.bg_blur === 'number' ? updated.bg_blur : 10,
    }


}

export async function transferRoomOwnership(currentOwnerId, roomId, newOwnerId) {
    const room = await db('rooms').where({ id: roomId }).whereNull('deleted_at').first();
    if (!room) {
        const err = new Error('Room not found');
        err.status = 404;
        throw err;
    }
    if (room.owner_id !== currentOwnerId) {
        const err = new Error('Only the room creator can transfer ownership')
        err.status = 403;
        throw err;
    }

    if (Number(newOwnerId) === Number(currentOwnerId)) {
        const err = new Error('You are already the owner');
        err.status = 400;
        throw err;
    }
    const targetMember = await db('room_members')
        .where({ room_id: roomId, user_id: Number(newOwnerId), status: 'accepted' })
        .first();
    if (!targetMember) {
        const err = new Error('Target user must be a member of this room');
        err.status = 400;
        throw err;
    }
    await db('rooms').where({ id: roomId }).update({ owner_id: Number(newOwnerId) });
    return {
        roomId,
        ownerId: Number(newOwnerId)
    }

}