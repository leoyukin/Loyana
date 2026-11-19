import http from 'http';
import app from './app.js';
import { initSocketServer } from './socket/index.js';

const PORT = process.env.PORT || 3001;

const httpServer = http.createServer(app);
initSocketServer(httpServer);
httpServer.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});