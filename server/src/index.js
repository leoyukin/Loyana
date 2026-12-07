import http from 'http';
import app, { sessionMiddleware } from './app.js';
import { initSocketServer } from './socket/index.js';
import { cleanupNekoOnBoot } from './services/neko.service.js';
import { attachNekoUpgrade } from './middleware/nekoProxy.js';
import { cleanupMusicOnBoot } from './services/music.service.js';

const PORT = process.env.PORT || 3001;

const httpServer = http.createServer(app);
initSocketServer(httpServer);
attachNekoUpgrade(httpServer, sessionMiddleware);
httpServer.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    cleanupNekoOnBoot();
    cleanupMusicOnBoot();
});