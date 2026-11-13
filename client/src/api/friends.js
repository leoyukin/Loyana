async function handleResponse(res) {
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.error || `Request failed: ${res.status}`);
    }
    return data;

}

export async function getFriends() {
    const res = await fetch('/api/friends');
    return handleResponse(res);

}

export async function getFriendRequests() {
    const res = await fetch('/api/friends/requests');
    return handleResponse(res);

}

export async function sendFriendRequest(username) {
    const res = await fetch('/api/friends/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
    });
    return handleResponse(res);

}

export async function acceptFriendRequest(requestId) {
    const res = await fetch(`/api/friends/requests/${requestId}/accept`, {
        method: 'POST',
    });
    return handleResponse(res);

}

export async function rejectFriendRequest(requestId) {
    const res = await fetch(`/api/friends/requests/${requestId}/reject`, {
        method: 'POST',
    });
    return handleResponse(res);
}