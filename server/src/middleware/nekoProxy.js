import { createProxyMiddleware } from 'http-proxy-middleware';
import { getLease } from '../services/neko.lease.js';
import { verifyRoomMember } from '../services/room.service.js';

export async function checkNekoAccess(userId) {
    if (!userId) {
        return { ok: false, status: 401, error: 'Authentication required' };
    }
    const lease = getLease();
    if (!lease) {
        return { ok: false, status: 404, error: 'Neko is not running' };
    }
    try {
        await verifyRoomMember(userId, lease.roomId);
        return { ok: true, lease };
    } catch {
        return { ok: false, status: 403, error: 'You are not a member of the active Neko room' };
    }
}

export async function requireNekoAccess(req, res, next) {
    const result = await checkNekoAccess(req.session?.userId);
    if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
    }
    return next();
}

export const nekoProxy = createProxyMiddleware({
    target: 'http://127.0.0.1:8080',
    changeOrigin: true,
    ws: true,

    pathRewrite: (path) => (path.startsWith('/neko') ? path : `/neko${path}`),
});

export function attachNekoUpgrade(httpServer, sessionMiddleware) {
    httpServer.on('upgrade', (req, socket, head) => {
        if (!req.url?.startsWith('/neko')) return;

        sessionMiddleware(req, {}, async () => {
            const result = await checkNekoAccess(req.session?.userId);
            if (!result.ok) {
                socket.write(`HTTP/1.1 ${result.status} Forbidden\r\n\r\n`);
                socket.destroy();
                return;
            }
            nekoProxy.upgrade(req, socket, head);
        });
    });
}