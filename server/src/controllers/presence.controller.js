import * as presenceService from '../services/presence.service.js';

export function heartbeat(req, res) {
    presenceService.recordHeartbeat(req.user.id, req.body?.active === true);
    return res.status(204).end();
}

export function goOffline(req, res) {
    presenceService.clearPresence(req.user.id);
    return res.status(204).end();
}