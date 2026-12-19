import * as presenceService from '../services/presence.service.js';
import { syncUserPresenceInRooms } from '../socket/index.js';

export function heartbeat(req, res) {
    presenceService.recordHeartbeat(req.user.id, req.body?.active === true);
    syncUserPresenceInRooms(req.user.id);
    return res.status(204).end();
}

export function goOffline(req, res) {
    presenceService.clearPresence(req.user.id);
    syncUserPresenceInRooms(req.user.id);
    return res.status(204).end();
}