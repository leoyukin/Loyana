import path from "node:path";
import db from "../db/index.js";
import fs from 'node:fs/promises'

const uploadDir = path.resolve('uploads');
const DM_SELECT = [
    'direct_messages.id',
    'direct_messages.sender_id as senderId',
    'direct_messages.recipient_id as recipientId',
    'direct_messages.content',
    'direct_messages.sticker_url as stickerUrl',
    'direct_messages.image_url as imageUrl',
    'direct_messages.read_at as readAt',
    'direct_messages.deleted_at as deletedAt',
    'direct_messages.created_at as createdAt',
    'users.username',
    'profiles.display_name as displayName',
    'profiles.avatar_url as avatarUrl',
];

async function deleteOldUpload(fileUrl) {
    if (!fileUrl) return;
    try {
        await fs.unlink(path.join(uploadDir, path.basename(fileUrl)));
    } catch {
        //
    }

}

async function deleteStickerIfUnused(fileUrl) {
    if (!fileUrl) return;
    const [inStickers, inRoomMsgs, inDms] = await Promise.all([
        db('stickers').where({ file_url: fileUrl }).first(),
        db('messages').where({ sticker_url: fileUrl }).first(),
        db('direct_messages').where({ sticker_url: fileUrl }).first(),
    ]);
    if (!inStickers && !inRoomMsgs && !inDms) {
        await deleteOldUpload(fileUrl);
    }
}

export async function getUnreadCounts(userId) {
    const rows = await db('direct_messages')
        .where({ recipient_id: userId })
        .whereNull('read_at')
        .whereNull('deleted_at')
        .groupBy('sender_id')
        .select('sender_id as senderId')
        .count('* as count');

    const counts = {};
    for (const row of rows) {
        counts[row.senderId] = Number(row.count);
    }
    return counts;
}

async function purgeExpiredGhostDMs() {
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    await db('direct_messages')
        .whereNotNull('deleted_at')
        .andWhere('deleted_at', '<=', threeHoursAgo)
        .del();
}

export async function markThreadRead(userId, friendId) {
    await db('direct_messages')
        .where({ sender_id: friendId, recipient_id: userId })
        .whereNull('read_at')
        .update({ read_at: new Date().toISOString() });
}

export async function verifyFriendship(userId, friendId) {
    if (!friendId || userId === friendId) {
        const err = new Error('Failed Request');
        err.status = 400;
        throw err;
    }

    const rows = await db('friendships')
        .where({ status: 'accepted' })
        .andWhere((qb) => {
            qb.where({ requester_id: userId, recipient_id: friendId }).orWhere({ requester_id: friendId, recipient_id: userId })
        }).first();

    if (!rows) {
        const err = new Error('You can only message accepted friends');
        err.status = 403;
        throw err;
    }
    return rows;
}

export async function getDirectMessages(userId, friendId) {
    await purgeExpiredGhostDMs();
    await verifyFriendship(userId, friendId);
    await markThreadRead(userId, friendId);

    return await db('direct_messages').join('users', 'direct_messages.sender_id', 'users.id')
        .join('profiles', 'users.id', 'profiles.user_id')
        .where((qb) =>
            qb.where({ sender_id: userId, recipient_id: friendId })
                .orWhere({ sender_id: friendId, recipient_id: userId })
        )
        .orderBy('direct_messages.created_at', 'asc').select(...DM_SELECT);

}

export async function createDirectMessage(senderId, recipientId, { content, stickerUrl, imageUrl }) {
    await purgeExpiredGhostDMs();
    try {
        await verifyFriendship(senderId, recipientId)
        const cleanContent = typeof content === 'string' ? content.trim() : '';
        if (!cleanContent && !stickerUrl && !imageUrl) {
            const err = new Error('Message cannot be empty');
            err.status = 400;
            throw err;
        }

        const [{ id: messageId }] = await db('direct_messages').insert({
            sender_id: senderId,
            recipient_id: recipientId,
            content: cleanContent || null,
            sticker_url: stickerUrl || null,
            image_url: imageUrl || null,
        }).returning('id');

        const row = await db('direct_messages')
            .join('users', 'direct_messages.sender_id', 'users.id')
            .join('profiles', 'users.id', 'profiles.user_id')
            .where('direct_messages.id', messageId)
            .select(...DM_SELECT)
            .first();
        return row;

    } catch (err) {
        await deleteOldUpload(imageUrl);
        throw err;
    }

}

export async function softDeleteDirectMessage(userId, messageId) {
    const msg = await db('direct_messages').where({ id: messageId }).first();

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

    const oldStickerUrl = msg.sticker_url;
    const oldImageUrl = msg.image_url;
    const deletedAt = new Date().toISOString();
    await db('direct_messages')
        .where({ id: messageId })
        .update({ content: null, sticker_url: null, image_url: null, deleted_at: deletedAt });
    await deleteStickerIfUnused(oldStickerUrl);
    await deleteOldUpload(oldImageUrl);

    return {
        id: msg.id, senderId: msg.sender_id, recipientId: msg.recipient_id, deletedAt
    }
}