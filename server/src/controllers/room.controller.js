import * as roomService from '../services/room.service.js';
import * as musicService from '../services/music.service.js';
import { emitToRoom, isRoomInWatchTogether } from '../socket/index.js';

export async function listRooms(req, res) {
    try {
        const rooms = await roomService.listUserRooms(req.user.id);
        return res.status(200).json({ rooms });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function createNewRoom(req, res) {
    try {
        const { name } = req.body;
        const avatarFile = req.files?.avatar?.[0];
        const bannerFile = req.files?.banner?.[0];

        const avatarUrl = avatarFile ? `/uploads/${avatarFile.filename}` : undefined;
        const bannerUrl = bannerFile ? `/uploads/${bannerFile.filename}` : undefined;

        const room = await roomService.createRoom(req.user.id, {
            name,
            avatarUrl,
            bannerUrl,
        });

        return res.status(201).json({ room });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function removeRoom(req, res) {
    try {
        const result = await roomService.deleteRoom(req.user.id, Number(req.params.id));
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}

export async function inviteToRoom(req, res) {
    try {
        const result = await roomService.inviteFriendToRoom(
            req.user.id,
            Number(req.params.id),
            req.body.username
        );
        return res.status(201).json({
            message: `Invited @${result.recipientUsername} to ${result.roomName}`,
            invite: result,
        });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function listRoomInvites(req, res) {
    try {
        const invites = await roomService.getPendingRoomInvites(req.user.id);
        return res.status(200).json({ invites });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function acceptRoomInvite(req, res) {
    try {
        const result = await roomService.respondToRoomInvite(req.user.id, Number(req.params.id), 'accept');
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function rejectRoomInvites(req, res) {
    try {
        const result = await roomService.respondToRoomInvite(req.user.id, Number(req.params.id), 'reject');
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function listMessages(req, res) {
    try {
        const messages = await roomService.getRoomMessages(req.user.id, Number(req.params.id));
        return res.status(200).json({ messages });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function sendMessage(req, res) {
    try {
        const message = await roomService.createRoomMessage(req.user.id, Number(req.params.id), req.body);
        return res.status(201).json({ message });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function listStickers(req, res) {
    try {
        const stickers = await roomService.listUserStickers(req.user.id);
        return res.status(201).json({ stickers });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

} export async function uploadStickers(req, res) {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Please select a sticker image' });
        }
        const sticker = await roomService.addSticker(req.user.id, `/uploads/${req.file.filename}`);
        return res.status(201).json({ sticker });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function removeSticker(req, res) {
    try {
        const result = await roomService.deleteSticker(req.user.id, Number(req.params.id));
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function updateBackground(req, res) {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Please select a background image' });
        }
        const result = await roomService.updateRoomBackground(req.user.id, Number(req.params.id), `/uploads/${req.file.filename}`);
        emitToRoom(result.roomId, 'room:bg_updated', result);
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function resetBackground(req, res) {
    try {
        const result = await roomService.clearRoomBackground(req.user.id, Number(req.params.id));
        emitToRoom(result.roomId, 'room:bg_updated', result);
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function sendImageMessages(req, res) {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Please select an image to send' });
        }
        const message = await roomService.createRoomMessage(req.user.id, Number(req.params.id), { content: req.body?.content, imageUrl: `/uploads/${req.file.filename}` });
        emitToRoom(message.roomId, 'chat:message', message);
        return res.status(201).json({ message });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function rotateStreamKey(req, res) {
    try {
        const result = await roomService.resetRoomStreamKey(req.user.id, Number(req.params.id));
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function uploadRoomMusic(req, res) {
    let track = null;
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Please select an audio File' });
        }
        const roomId = Number(req.params.id);
        track = musicService.buildUploadedTrack(req.file, req.user.username);
        await roomService.verifyRoomMember(req.user.id, roomId);
        if (isRoomInWatchTogether(roomId)) {
            const err = new Error('Stop Watch Together before using the Jukebox');
            err.status = 409;
            throw err;
        }
        const jukebox = await musicService.enqueueTrack(roomId, track);
        emitToRoom(roomId, 'music:state', jukebox);
        return res.status(201).json({ jukebox });
    } catch (err) {
        if (track) await musicService.deleteMusicFile(track.audioUrl);
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function queueRoomMusicLink(req, res) {
    try {
        const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';

        if (!rawUrl) {
            return res.status(400).json({ error: 'Please enter a track link' });
        }
        const roomId = Number(req.params.id);

        await roomService.verifyRoomMember(req.user.id, roomId);
        if (isRoomInWatchTogether(roomId)) {
            return res.status(409).json({ error: 'Stop Watch Together before using the Jukebox' });
        }

        const track = await musicService.downloadTrackFromUrl(rawUrl, req.user.username, req.user.role);

        const jukebox = await musicService.enqueueTrack(roomId, track);

        emitToRoom(roomId, 'music:state', jukebox);

        return res.status(201).json({
            jukebox
        })
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function editRoom(req, res) {
    try {
        const roomId = Number(req.params.id);
        const name = req.body?.name;
        const bgBlur = req.body?.bgBlur !== undefined && req.body.bgBlur !== ''
            ? Number(req.body.bgBlur)
            : undefined;
        const avatarUrl = req.files?.avatar?.[0] ? `/uploads/${req.files.avatar[0].filename}` : undefined;
        const bannerUrl = req.files?.banner?.[0] ? `/uploads/${req.files.banner[0].filename}` : undefined;

        const room = await roomService.updateRoomDetails(req.user.id, roomId, { name, avatarUrl, bannerUrl, bgBlur });
        emitToRoom(roomId, 'room:updated', room);
        return res.status(200).json({ room });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function transferRoomOwnership(req, res) {
    try {
        const roomId = Number(req.params.id);
        const newOwnerId = Number(req.body?.newOwnerId);

        const result = await roomService.transferRoomOwnership(req.user.id, roomId, newOwnerId);
        emitToRoom(roomId, 'room:updated', {
            id: roomId,
            ownerId: result.ownerId
        });

        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}