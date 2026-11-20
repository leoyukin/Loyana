let lease = null;

export function getLease() {
    return lease;
}

export function acquireLease(roomId, ownerId) {
    if (lease && lease.roomId !== roomId) {
        return { ok: false, reason: 'busy' };
    }
    if (!lease) {
        lease = { roomId, ownerId, startedAt: Date.now() };
    }
    return { ok: true, lease };
}

export function releaseLease(roomId) {
    if (lease && lease.roomId === roomId) {
        lease = null;
        return true;
    }
    return false;
}

export function resetLeaseForTests() {
    lease = null;
}