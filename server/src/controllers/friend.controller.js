import * as friendService from '../services/friend.service.js';

export async function listFriends(req, res) {
    try {
        const friends = await friendService.getFriendsList(req.user.id)
        return res.status(200).json({ friends });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function listRequests(req, res) {
    try {
        const requests = await friendService.getIncomingRequests(req.user.id);
        return res.status(200).json({ requests });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function sendRequest(req, res) {
    try {
        const result = await friendService.sendFriendRequest(req.user.id, req.body.username);
        return res.status(201).json({
            message: `Friend request sent to @${result.recipientUsername}`,
            request: result,
        });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function acceptRequest(req, res) {
    try {
        const result = await friendService.respondToRequest(req.user.id, Number(req.params.id),
            'accept');
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function rejectRequest(req, res) {
    try {
        const result = await friendService.respondToRequest(req.user.id, Number(req.params.id),
            'reject');
        return res.status(200).json(result);
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}