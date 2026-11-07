export async function getHealth() {
    const res = await fetch('/api/health');
    if (!res.ok) {
        throw new Error(`Health check failed: ${res.status}`);
    }
    const data = await res.json();
    return data;
}