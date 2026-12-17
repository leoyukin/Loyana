import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import db from '../db/index.js';
import { getStatus } from './presence.service.js';
import { getLease } from './neko.lease.js';
import { stopNeko } from './neko.service.js';
import { purgeExpiredDeletedRooms } from './room.service.js';
import { resetRoomFromNeko } from '../socket/index.js';
const uploadDir = path.resolve('uploads');
async function deleteUploadFile(fileUrl) {
    if (!fileUrl) return;
    try {
        await fs.unlink(path.join(uploadDir, path.basename(fileUrl)));
    } catch {
        // file already gone
    }
}
export async function getAdminOverview() {
    await purgeExpiredDeletedRooms();
    const [users, activeRooms, deletedRooms] = await Promise.all([
        db('users').select('id'),
        db('rooms').whereNull('deleted_at').count('* as count').first(),
        db('rooms').whereNotNull('deleted_at').count('* as count').first(),
    ]);
    const onlineUsers = users.filter((u) => getStatus(u.id) !== 'offline').length;
    const lease = getLease();
    let nekoLease = null;
    if (lease) {
        const [room, owner] = await Promise.all([
            db('rooms').where({ id: lease.roomId }).select('name').first(),
            db('users').where({ id: lease.ownerId }).select('username').first(),
        ]);
        nekoLease = {
            ...lease,
            roomName: room?.name || `Room #${lease.roomId}`,
            ownerUsername: owner?.username || 'unknown',
        };
    }
    return {
        stats: {
            totalUsers: users.length,
            onlineUsers,
            activeRooms: Number(activeRooms?.count || 0),
            deletedRooms: Number(deletedRooms?.count || 0),
            uptimeSeconds: Math.floor(process.uptime()),
            memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        },
        nekoLease,
    };
}
export async function listInviteCodes() {
    const rows = await db('invite_codes')
        .leftJoin('users as creator', 'invite_codes.created_by', 'creator.id')
        .leftJoin('users as redeemer', 'invite_codes.used_by', 'redeemer.id')
        .orderBy('invite_codes.created_at', 'desc')
        .select(
            'invite_codes.id',
            'invite_codes.code',
            'invite_codes.target_role as targetRole',
            'invite_codes.max_uses as maxUses',
            'invite_codes.use_count as useCount',
            'invite_codes.never_expires as neverExpires',
            'invite_codes.is_revoked as isRevoked',
            'invite_codes.expires_at as expiresAt',
            'invite_codes.created_at as createdAt',
            'creator.username as createdByUsername',
            'redeemer.username as usedByUsername'
        );
    return rows.map((r) => ({
        ...r,
        neverExpires: Boolean(r.neverExpires),
        isRevoked: Boolean(r.isRevoked),
    }));
}
export async function createInviteCode(adminId, { code, targetRole = 'member', maxUses = 1, expiresInDays = 7, neverExpires = false }) {
    if (!['member', 'trusted'].includes(targetRole)) {
        const err = new Error('Target role must be member or trusted');
        err.status = 400;
        throw err;
    }
    let finalCode;
    if (typeof code === 'string' && code.trim()) {
        finalCode = code.trim().toUpperCase();
        if (!/^[A-Z0-9_-]{4,32}$/.test(finalCode)) {
            const err = new Error('Custom code must be 4-32 letters, numbers, - or _');
            err.status = 400;
            throw err;
        }
    } else {
        const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
        const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
        finalCode = `LOYANA-${partA}-${partB}`;
    }
    const existing = await db('invite_codes').where({ code: finalCode }).first();
    if (existing) {
        const err = new Error('Invite code already exists');
        err.status = 409;
        throw err;
    }
    const parsedMaxUses = maxUses === null || maxUses === '' ? null : Number(maxUses);
    if (parsedMaxUses !== null && (!Number.isInteger(parsedMaxUses) || parsedMaxUses < 1)) {
        const err = new Error('Max uses must be a positive whole number or unlimited');
        err.status = 400;
        throw err;
    }
    const permanent = Boolean(neverExpires);
    const days = Number(expiresInDays) || 7;
    if (!permanent && (days < 1 || days > 365)) {
        const err = new Error('Expiry days must be between 1 and 365');
        err.status = 400;
        throw err;
    }
    const expiresAt = permanent
        ? '9999-12-31T23:59:59.000Z'
        : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    const [{ id }] = await db('invite_codes').insert({
        code: finalCode,
        target_role: targetRole,
        created_by: adminId,
        max_uses: parsedMaxUses,
        use_count: 0,
        never_expires: permanent,
        is_revoked: false,
        expires_at: expiresAt,
    }).returning('id');
    const invites = await listInviteCodes();
    return invites.find((i) => i.id === id);
}
export async function revokeInviteCode(inviteId) {
    const invite = await db('invite_codes').where({ id: inviteId }).first();
    if (!invite) {
        const err = new Error('Invite code not found');
        err.status = 404;
        throw err;
    }
    await db('invite_codes').where({ id: inviteId }).update({ is_revoked: true });
    return { revoked: true, id: inviteId };
}

export async function deleteInviteCode(inviteId) {
    const invite = await db('invite_codes').where({ id: inviteId }).first();
    if (!invite) {
        const err = new Error('Invite code not found');
        err.status = 404;
        throw err;
    }
    const exhausted = invite.max_uses !== null && invite.use_count >= invite.max_uses;
    if (!invite.is_revoked && !exhausted) {
        const err = new Error('Revoke active invite before deleting');
        err.status = 400;
        throw err;
    }
    await db('invite_codes').where({ id: inviteId }).del();
    return {
        deleted: true,
        id: inviteId
    }

}


export async function listAllUsers() {
    const rows = await db('users')
        .leftJoin('profiles', 'users.id', 'profiles.user_id')
        .orderBy('users.id', 'asc')
        .select(
            'users.id',
            'users.username',
            'users.email',
            'users.role',
            'users.created_at as createdAt',
            'profiles.display_name as displayName',
            'profiles.avatar_url as avatarUrl'
        );
    return rows.map((u) => ({
        ...u,
        status: getStatus(u.id),
    }));
}
export async function updateUserRole(adminId, targetUserId, nextRole) {
    if (!['member', 'trusted'].includes(nextRole)) {
        const err = new Error('Role must be member or trusted');
        err.status = 400;
        throw err;
    }
    if (adminId === targetUserId) {
        const err = new Error('You cannot change your own role');
        err.status = 400;
        throw err;
    }
    const target = await db('users').where({ id: targetUserId }).first();
    if (!target) {
        const err = new Error('User not found');
        err.status = 404;
        throw err;
    }
    if (target.role === 'admin') {
        const err = new Error('Cannot modify another admin account');
        err.status = 403;
        throw err;
    }
    await db('users').where({ id: targetUserId }).update({ role: nextRole });
    const users = await listAllUsers();
    return users.find((u) => u.id === targetUserId);
}
export async function listDeletedRooms() {
    await purgeExpiredDeletedRooms();
    return db('rooms')
        .join('users', 'rooms.owner_id', 'users.id')
        .whereNotNull('rooms.deleted_at')
        .orderBy('rooms.deleted_at', 'desc')
        .select(
            'rooms.id',
            'rooms.name',
            'rooms.owner_id as ownerId',
            'rooms.deleted_at as deletedAt',
            'rooms.created_at as createdAt',
            'users.username as ownerUsername'
        );
}
export async function restoreDeletedRoom(roomId) {
    await purgeExpiredDeletedRooms();
    const room = await db('rooms').where({ id: roomId }).whereNotNull('deleted_at').first();
    if (!room) {
        const err = new Error('Deleted room not found or recovery window expired');
        err.status = 404;
        throw err;
    }
    await db('rooms').where({ id: roomId }).update({ deleted_at: null });
    return { restored: true, id: roomId, name: room.name };
}
export async function purgeDeletedRoomNow(roomId) {
    const room = await db('rooms').where({ id: roomId }).whereNotNull('deleted_at').first();
    const query = await db('messages').where({ room_id: roomId }).whereNotNull('image_url').select('image_url');
    if (!room) {
        const err = new Error('Deleted room not found');
        err.status = 404;
        throw err;
    }
    for (const m of query) {
        await deleteUploadFile(m.image_url);
    }
    await deleteUploadFile(room.avatar_url);
    await deleteUploadFile(room.banner_url);
    await deleteUploadFile(room.bg_url);
    await db('rooms').where({ id: roomId }).del();
    return { purged: true, id: roomId };
}
export async function forceStopNeko() {
    const lease = getLease();
    if (!lease) {
        return { stopped: false, message: 'Neko is not currently running' };
    }
    await stopNeko(lease.roomId);
    resetRoomFromNeko(lease.roomId);
    return { stopped: true, roomId: lease.roomId };
}

export async function createPasswordResetCode(adminId, targetUserId) {
    if (adminId === targetUserId) {
        const err = new Error('Use profile/account settings instead of resetting your own admin account');
        err.status = 400;
        throw err;
    }
    const target = await db('users').where({ id: targetUserId }).first();
    if (!target) {
        const err = new Error('User not found');
        err.status = 404;
        throw err;
    }
    if (target.role === 'admin') {
        const err = new Error('Cannot generate reset code for another admin');
        err.status = 403;
        throw err;
    }

    await db('password_reset_tokens')
        .where({ user_id: targetUserId })
        .whereNull('used_at')
        .del();

    const partA = crypto.randomBytes(3).toString('hex').toUpperCase();
    const partB = crypto.randomBytes(3).toString('hex').toUpperCase();
    const rawCode = `RST-${partA}-${partB}`;

    const tokenHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await db('password_reset_tokens').insert({ user_id: targetUserId, token_hash: tokenHash, created_by: adminId, expires_at: expiresAt });
    return {
        code: rawCode,
        username: target.username,
        expiresAt,
    }

}

export async function clearSecurityLogs() {
    const deletedCount = await db('login_attempts').del();
    return { cleared: true, deletedCount };
}