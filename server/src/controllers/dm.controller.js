import * as dmService from '../services/dm.service.js';
import { emitToUsers } from '../socket/index.js';


export async function getUnread(req, res) {
    try {
        const counts = await dmService.getUnreadCounts(req.user.id);
        return res.status(200).json({ counts });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}


export async function listMessages(req, res) {
    try {
        const friendId = Number(req.params.friendId);
        const messages = await dmService.getDirectMessages(req.user.id, friendId);
        emitToUsers([req.user.id], 'dm:thread_read', { friendId });

        return res.status(200).json({ messages });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}


export async function markRead(req, res) {
    try {
        const friendId = Number(req.params.friendId);
        await dmService.markThreadRead(req.user.id, friendId);
        emitToUsers([req.user.id], 'dm:thread_read', { friendId });
        return res.status(200).json({ ok: true });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}


export async function sendDmImage(req, res) {
    try {
        if (!req.file) return res.status(400).json({ error: 'Please select an image to send' });

        const friendId = Number(req.params.friendId);
        const message = await dmService.createDirectMessage(req.user.id, friendId, { content: req.body?.content, imageUrl: `/uploads/${req.file.filename}` });
        emitToUsers([req.user.id, friendId], 'dm:message', message);
        return res.status(201).json({ message });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}