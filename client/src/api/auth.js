export async function handleResponse(res) {
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.error || `Request failed: ${res.status}`);
    }
    return data;

}

// POST send and return
export async function login({ email, password }) {
    const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
    });
    return handleResponse(res);

}


// POST => sends and returns the {user}
export async function register({ email, username, password, inviteCode }) {
    const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, password, inviteCode }),
    });
    return handleResponse(res);
}

// POST => destroy session cookie
export async function logout() {
    const res = await fetch('/api/auth/logout', {
        method: 'POST',
    });
    return handleResponse(res);
}

// GET => if(active) return user
export async function getMe() {
    const res = await fetch('/api/auth/me');
    return handleResponse(res);
}

// GET => security audit
export async function getLoginAttempts() {
    const res = await fetch('/api/auth/login-attempts');
    return handleResponse(res)

}

export async function resetPassword({ email, code, newPassword }) {
    const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, newPassword })
    });
    return handleResponse(res);
}

