import fs from 'fs/promises';
import path from 'path';
import db from '../db/index.js';
const uploadDir = path.resolve('uploads');

async function deleteOldUpload(fileUrl) {
    if (!fileUrl) return;

    const filename = path.basename(fileUrl);
    const fullPath = path.join(uploadDir, filename);
    try {
        await fs.unlink(fullPath);
    } catch {

    }
}
export async function getProfileByUsername(username) {
    const row = await db('users')
        .join('profiles', 'users.id', 'profiles.user_id')
        .where('users.username', username)
        .select(
            'users.id',
            'users.username',
            'users.role',
            'profiles.display_name as displayName',
            'profiles.bio',
            'profiles.avatar_url as avatarUrl',
            'profiles.banner_url as bannerUrl',
            'profiles.updated_at as updatedAt',
            'profiles.thought_text as thoughtText',
            'profiles.thought_updated_at as thoughtUpdatedAt',
        )
        .first();
    return row || null;
}
export async function updateUserProfile(userId, { displayName, bio, avatarUrl, bannerUrl }) {

    const currentProfile = await db('profiles').where({ user_id: userId }).first();
    const updates = { updated_at: db.fn.now() };
    if (displayName !== undefined) updates.display_name = displayName.trim();
    if (bio !== undefined) updates.bio = bio.trim();
    if (avatarUrl !== undefined) updates.avatar_url = avatarUrl;
    if (bannerUrl !== undefined) updates.banner_url = bannerUrl;
    // 2. Save the new URLs to SQLite
    await db('profiles').where({ user_id: userId }).update(updates);
    // 3. Delete old files from disk if they were replaced!
    if (avatarUrl && currentProfile?.avatar_url && currentProfile.avatar_url !== avatarUrl) {
        await deleteOldUpload(currentProfile.avatar_url);
    }
    if (bannerUrl && currentProfile?.banner_url && currentProfile.banner_url !== bannerUrl) {
        await deleteOldUpload(currentProfile.banner_url);
    }
    const user = await db('users').where({ id: userId }).first();
    return getProfileByUsername(user.username);
}

export async function updateUserThought(userId, rawText) {
    const clean = typeof rawText === 'string' ? rawText.trim() : '';

    if (clean.length > 60) {
        const err = new Error('Thought must be 60 characters or fewer');
        err.status = 400;
        throw err;
    }

    const thoughtText = clean || null;
    const thoughtUpdatedAt = thoughtText ? new Date().toISOString() : null;

    await db('profiles').where({ user_id: userId }).update({
        thought_text: thoughtText,
        thought_updated_at: thoughtUpdatedAt
    });

    return {
        userId,
        thoughtText,
        thoughtUpdatedAt
    }

}