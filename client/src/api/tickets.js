import { handleResponse } from '../api/auth.js'

export async function submitBugTicket({ subject, description }) {
    const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, description })
    });

    return handleResponse(res);

}