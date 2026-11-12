import db from '../db/index.js';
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
            'profiles.updated_at as updatedAt'
        )
        .first();
    return row || null;
}
export async function updateUserProfile(userId, { displayName, bio, avatarUrl, bannerUrl }) {
    const updates = { updated_at: db.fn.now() };
    if (displayName !== undefined) updates.display_name = displayName.trim();
    if (bio !== undefined) updates.bio = bio.trim();
    if (avatarUrl !== undefined) updates.avatar_url = avatarUrl;
    if (bannerUrl !== undefined) updates.banner_url = bannerUrl;
    await db('profiles').where({ user_id: userId }).update(updates);
    const user = await db('users').where({ id: userId }).first();
    return getProfileByUsername(user.username);
}