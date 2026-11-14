const OFFLINE_AFTER_MS = 90 * 1000;
const presence = new Map();
export function recordHeartbeat(userId, active) {
    presence.set(userId, { lastSeen: Date.now(), active: Boolean(active) });
}
export function clearPresence(userId) {
    presence.delete(userId);
}
export function getStatus(userId) {
    const entry = presence.get(userId);
    if (!entry || Date.now() - entry.lastSeen > OFFLINE_AFTER_MS) return 'offline';
    return entry.active ? 'online' : 'away';
}