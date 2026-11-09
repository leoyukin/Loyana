import { getUserById } from "../services/auth.service.js";

export async function requireAuth(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    const user = await getUserById(req.session.userId);

    if (!user) {
        return res.status(401).json({ error: 'User not found' });
    }

    req.user = user;
    next()
}

export function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
        }
        next();
    };
}