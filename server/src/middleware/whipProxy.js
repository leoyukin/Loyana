import { createProxyMiddleware } from "http-proxy-middleware";
import { verifyRoomMember } from "../services/room.service.js";

export async function requireWhipOrWhepAccess(req, res, next) {
    const match = /^\/room_(\d+)\/(whip|whep)(\/|$)/.exec(req.url || '');
    if (!match) {
        return res.status(404).json({ error: 'Invalid stream endpoint' });
    }
    const roomId = Number(match[1]);
    const endpointType = match[2];
    if (endpointType === 'whep') {
        if (!req.session?.userId) return res.status(401).json({ error: 'Authentication required' });
        try {
            await verifyRoomMember(req.session?.userId, roomId);
        } catch {
            return res.status(403).json({ error: 'Insufficient permissions' });

        }
    }
    return next();

}

export const whipProxy = createProxyMiddleware({
    target: 'http://127.0.0.1:8889',
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/whip/, ''),
    on: {
        proxyRes(proxyRes) {
            const loc = proxyRes.headers.location;
            if (typeof loc === 'string' && loc.startsWith('/') && !loc.startsWith('/whip/')) {
                proxyRes.headers.location = `/whip${loc}`;
            }
        },
    },
});