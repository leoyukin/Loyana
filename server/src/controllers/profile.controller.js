import * as profileService from '../services/profile.service.js';
import { broadcastUserThought } from '../socket/index.js';

export async function getProfile(req, res) {
    const { username } = req.params;
    const profile = await profileService.getProfileByUsername(username);

    if (!profile) {
        return res.status(404).json({ error: 'Profile not found' });
    }

    return res.status(200).json({ profile });
}

export async function updateMyProfile(req, res) {
    try {
        const { displayName, bio } = req.body;
        const avatarFile = req.files?.avatar?.[0];
        const bannerFile = req.files?.banner?.[0];

        const avatarUrl = avatarFile ? `/uploads/${avatarFile.filename}` : undefined;
        const bannerUrl = bannerFile ? `/uploads/${bannerFile.filename}` : undefined;

        const profile = await profileService.updateUserProfile(req.user.id, {
            displayName,
            bio,
            avatarUrl,
            bannerUrl,
        });

        return res.status(200).json({ profile });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function updateMyThought(req, res) {
    try {
        const result = await profileService.updateUserThought(req.user.id, req.body?.thoughtText);
        broadcastUserThought(req.user.id, result.thoughtText);
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}