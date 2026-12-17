import db from "../db/index.js";
import { getStatus } from './presence.service.js';

export async function sendFriendRequest(requesterId, rawUsername) {
    const cleanUsername = typeof rawUsername === 'string'
        ? rawUsername.trim().replace(/^@/, '')
        : '';

    if (!cleanUsername) {
        const err = new Error('Please enter a username');
        err.status = 400;
        throw err;
    }
    const targetUser = await db('users')
        .whereRaw('LOWER(username) = LOWER(?)', [cleanUsername])
        .first();

    if (!targetUser) {
        const err = new Error(`User "@${cleanUsername}" does not exist`);
        err.status = 404;
        throw err;
    }
    if (targetUser.id === requesterId) {
        const err = new Error('You cannot add yourself as a friend');
        err.status = 400;
        throw err;
    }

    const existing = await db('friendships')
        .where({ requester_id: requesterId, recipient_id: targetUser.id })
        .orWhere({ requester_id: targetUser.id, recipient_id: requesterId })
        .first();

    if (existing) {
        const err = new Error(
            existing.status === 'accepted'
                ? `You are already friends with @${targetUser.username}`
                : existing.requester_id === requesterId
                    ? `Friend request already sent to @${targetUser.username}`
                    : `@${targetUser.username} already sent you a request - check notifications`
        );
        err.status = 409;
        throw err;
    }
    const [{ id: requestId }] = await db('friendships').insert({
        requester_id: requesterId,
        recipient_id: targetUser.id,
        status: 'pending',
    }).returning('id');
    return {
        id: requestId,
        recipientUsername: targetUser.username,
    }
}

export async function getFriendsList(userId) {
    const rows = await db('friendships')
        .where({ status: 'accepted' })
        .andWhere((qb) => {
            qb.where({ requester_id: userId }).orWhere({ recipient_id: userId })
        });

    if (rows.length === 0) return [];

    const friendIds = rows.map((row) =>
        row.requester_id === userId ? row.recipient_id : row.requester_id
    );
    const friends = await db('users')
        .join('profiles', 'users.id', 'profiles.user_id')
        .whereIn('users.id', friendIds)
        .select(
            'users.id',
            'users.username',
            'users.role',
            'profiles.display_name as displayName',
            'profiles.bio',
            'profiles.avatar_url as avatarUrl',
            'profiles.banner_url as bannerUrl'
        );
    return friends.map((friend) => ({ ...friend, status: getStatus(friend.id) }));
}

export async function getIncomingRequests(userId) {
    return db('friendships')
        .join('users', 'friendships.requester_id', 'users.id')
        .join('profiles', 'users.id', 'profiles.user_id')
        .where('friendships.recipient_id', userId)
        .andWhere('friendships.status', 'pending')
        .orderBy('friendships.created_at', 'desc')
        .select(
            'friendships.id as requestId',
            'friendships.created_at as createdAt',
            'users.id as userId',
            'users.username',
            'users.role',
            'profiles.display_name as displayName',
            'profiles.avatar_url as avatarUrl'
        );

}

export async function respondToRequest(userId, requestId, action) {
    const request = await db('friendships').where({ id: requestId }).first();

    if (!request) {
        const err = new Error('Friend request not found');
        err.status = 404;
        throw err;
    }

    if (request.recipient_id !== userId) {
        const err = new Error('You cannot respond to this friend request');
        err.status = 403;
        throw err;
    }

    if (request.status !== 'pending') {
        const err = new Error('Friend request has already been handled');
        err.status = 400;
        throw err;
    }

    if (action === 'accept') {
        await db('friendships')
            .where({ id: requestId })
            .update({ status: 'accepted', updated_at: db.fn.now() });
        return { status: 'accepted' };
    }

    await db('friendships').where({ id: requestId }).del();
    return { status: 'rejected' };


}