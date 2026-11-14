export async function sendHeartbeat(active) {
    const res = await fetch('/api/presence/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active }),
    })
    if (!res.ok) throw new Error('Heartbeat failed');

}

export function sendOffline() {
    navigator.sendBeacon('/api/presence/offline', new Blob([], { type: 'application/json' }));
}