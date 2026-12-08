import { handleResponse } from "./auth.js";

export async function getAdminOverview() {
    const res = await fetch('/api/admin/overview');
    return handleResponse(res);

}

export async function getAdminInvites() {
    const res = await fetch('/api/admin/invites');
    return handleResponse(res);

}

export async function getAdminUsers() {
    const res = await fetch('/api/admin/users');
    return handleResponse(res);

}

export async function getDeletedRooms() {
    const res = await fetch('/api/admin/deleted-rooms');
    return handleResponse(res);

}

export async function getAdminTickets() {
    const res = await fetch('/api/admin/tickets');
    return handleResponse(res);

}

export async function createAdminInvite(payload) {
    const res = await fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    return handleResponse(res);

}

export async function changeAdminUserRole(userId, role) {
    const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
    });

    return handleResponse(res);

}

export async function updateAdminTicketStatus(tickedId, status) {
    const res = await fetch(`/api/admin/tickets/${tickedId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
    });

    return handleResponse(res);

}

export async function revokeAdminInvite(inviteId) {
    const res = await fetch(`/api/admin/invites/${inviteId}/revoke`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' }
    });

    return handleResponse(res);

}

export async function deleteAdminInvite(inviteId) {
    const res = await fetch(`/api/admin/invites/${inviteId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
    });
    return handleResponse(res);

}

export async function restoreAdminRoom(roomId) {
    const res = await fetch(`/api/admin/deleted-rooms/${roomId}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    });

    return handleResponse(res);

}


export async function purgeAdminRooms(roomId) {
    const res = await fetch(`/api/admin/deleted-rooms/${roomId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
    });

    return handleResponse(res);

}

export async function stopAdminNeko() {
    const res = await fetch('/api/admin/neko/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    });

    return handleResponse(res);

}

export async function deleteAdminTickets(tickedId) {
    const res = await fetch(`/api/admin/tickets/${tickedId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
    });

    return handleResponse(res);

}

export async function issueAdminResetCode(userId) {
    const res = await fetch(`/api/admin/users/${userId}/reset-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    });
    return handleResponse(res);

}

export async function clearAdminLoginAttempts() {
    const res = await fetch('/api/admin/login-attempts', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
    });
    return handleResponse(res);
}