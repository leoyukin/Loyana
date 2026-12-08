import { handleResponse } from "./auth.js";

export async function getUnreadDmCounts() {
    const res = await fetch('/api/dms/unread');
    return handleResponse(res);
}

export async function getDirectMessages(friendId) {
    const res = await fetch(`/api/dms/${friendId}`);
    return handleResponse(res);

}

export async function markDmRead(friendId) {
    const res = await fetch(`/api/dms/${friendId}/read`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ friendId })
    })

    return handleResponse(res);

}

export async function uploadDmImage(friendId, file, content = '') {
    const formData = new FormData();
    formData.append('image', file);
    if (content) {
        formData.append('content', content);
    }

    const res = await fetch(`/api/dms/${friendId}/images`, {
        method: 'POST',
        body: formData
    });

    return handleResponse(res);

}