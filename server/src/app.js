import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import authRoutes from './routes/auth.routes.js';
import path from 'path';
import profileRoutes from './routes/profile.routes.js';
import friendRoutes from './routes/friend.routes.js';
import presenceRoutes from './routes/presence.routes.js';
import roomRoutes from './routes/room.routes.js';
import adminRoutes from './routes/admin.routes.js';
import ticketRoutes from './routes/ticket.routes.js';
import dmRoutes from './routes/dm.routes.js';
import { requireNekoAccess, nekoProxy } from './middleware/nekoProxy.js';
import { requireWhipOrWhepAccess, whipProxy } from './middleware/whipProxy.js';
import { handleMediaMtxAuth } from './services/mediamtx.service.js';

const app = express();

app.set('trust proxy', 1);

if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET must be set in production');
}


const PgSession = connectPgSimple(session);
const sessionStore =
    process.env.DATABASE_URL && process.env.NODE_ENV !== 'test'
        ? new PgSession({
            conString: process.env.DATABASE_URL,
            createTableIfMissing: true,
        })
        : undefined;

export const sessionMiddleware = session({
    store: sessionStore,
    secret: process.env.SESSION_SECRET || 'dev-secret-change-in-prod',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
    },
});

app.use(sessionMiddleware);
app.use('/neko', requireNekoAccess, nekoProxy);
app.use('/whip', requireWhipOrWhepAccess, whipProxy);
app.use(express.json());

app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

app.post('/api/mediamtx/auth', async (req, res) => {
    const result = await handleMediaMtxAuth(req.body);
    return res.status(result.status).end();
});

app.use('/uploads', express.static(path.resolve('uploads')));
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/dms', dmRoutes);
app.use('/api/presence', presenceRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/rooms', roomRoutes);

if (process.env.SERVE_CLIENT === 'true') {
    const clientDist = path.resolve('..', 'client', 'dist');
    app.use(express.static(clientDist));

    app.use((req, res, next) => {
        if (req.method === 'GET' &&
            !req.path.startsWith('/api') &&
            !req.path.startsWith('/uploads') &&
            !req.path.startsWith('/whip') &&
            !req.path.startsWith('/neko')
        ) {
            return res.status(404).sendFile(path.join(clientDist, 'index.html'));
        }
        next();
    });
}

app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
});

export default app;