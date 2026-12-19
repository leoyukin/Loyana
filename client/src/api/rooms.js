async function handleResponse(res) {
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.error || `Request failed: ${res.status}`);
    }
    return data;

}

export async function getRooms() {
    const res = await fetch('/api/rooms');
    return handleResponse(res);

}

export async function createRoom(formData) {
    const res = await fetch('/api/rooms', {
        method: 'POST',
        body: formData,
    });
    return handleResponse(res);

}

export async function deleteRoom(roomId) {
    const res = await fetch(`/api/rooms/${roomId}`, {
        method: 'DELETE',
    });
    return handleResponse(res);

}

export async function inviteToRoom(roomId, username) {
    const res = await fetch(`/api/rooms/${roomId}/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
    });
    return handleResponse(res);

}

export async function getRoomInvites() {
    const res = await fetch('/api/rooms/invites');
    return handleResponse(res);

}

export async function acceptRoomInvite(inviteId) {
    const res = await fetch(`/api/rooms/invites/${inviteId}/accept`, {
        method: 'POST',
    });
    return handleResponse(res);

}

export async function rejectRoomInvite(inviteId) {
    const res = await fetch(`/api/rooms/invites/${inviteId}/reject`, {
        method: 'POST',
    });
    return handleResponse(res);

}

export async function getRoomMessages(roomId) {
    const res = await fetch(`/api/rooms/${roomId}/messages`);
    return handleResponse(res);

}

export async function getStickers() {
    const res = await fetch('/api/rooms/stickers');
    return handleResponse(res);

}

export async function uploadSticker(file) {
    const formData = new FormData();
    formData.append('sticker', file);
    const res = await fetch('/api/rooms/stickers', {
        method: 'POST',
        body: formData,
    });
    return handleResponse(res);

}

export async function deleteSticker(stickerId) {
    const res = await fetch(`/api/rooms/stickers/${stickerId}`, {
        method: 'DELETE',
    });
    return handleResponse(res);

}

export async function uploadRoomBackground(roomId, file) {
    const formData = new FormData();
    formData.append('background', file);
    const res = await fetch(`/api/rooms/${roomId}/background`, {
        method: 'PATCH',
        body: formData,
    });
    return handleResponse(res);

}

export async function resetRoomBackground(roomId) {
    const res = await fetch(`/api/rooms/${roomId}/background`, {
        method: 'DELETE',
    });
    return handleResponse(res);

}

export async function uploadChatImage(roomId, file, content = '') {
    const formData = new FormData();
    formData.append('image', file);
    if (content) {
        formData.append('content', content);
    }
    const res = await fetch(`/api/rooms/${roomId}/images`, {
        method: 'POST',
        body: formData,
    });
    return handleResponse(res);

}

export async function resetRoomStreamKey(roomId) {
    const res = await fetch(`/api/rooms/${roomId}/stream-key/reset`, {
        method: 'POST',
    })
    return handleResponse(res);
}

export async function uploadRoomMusicFile(roomId, file) {
    const formData = new FormData()
    formData.append('music', file);
    const res = await fetch(`/api/rooms/${roomId}/music/upload`, {
        method: 'POST',
        body: formData
    });

    return handleResponse(res);

}

export async function queueRoomMusicUrl(roomId, url) {
    const res = await fetch(`/api/rooms/${roomId}/music/link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
    });

    return handleResponse(res);

}

export async function updateRoomDetails(roomId, formData) {
    const res = await fetch(`/api/rooms/${roomId}`, {
        method: 'PATCH',
        body: formData,
    });
    return handleResponse(res);
}

export async function transferRoomOwnership(roomId, newOwnerId) {
    const res = await fetch(`/api/rooms/${roomId}/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newOwnerId }),
    });
    return handleResponse(res);
}