async function handleResponse(res) {
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.error || `Request failed: ${res.status}`);
    }
    return data;

}

export async function getProfile(username) {
    const res = await fetch(`/api/profile/${encodeURIComponent(username)}`);
    return handleResponse(res);

}

export async function updateProfile(formData) {
    const res = await fetch('/api/profile', {
        method: 'PATCH',
        body: formData,
    });
    return handleResponse(res);

}

export async function updateThought(thoughtText) {
    const res = await fetch('/api/profile/thought', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thoughtText }),
    });
    return handleResponse(res);
}