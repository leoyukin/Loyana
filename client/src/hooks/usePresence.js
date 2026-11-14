import { useEffect, useState } from "react";
import { sendHeartbeat, sendOffline } from "../api/presence.js";

const HEARTBEAT_MS = 20 * 1000;
const IDLE_AFTER_MS = 5 * 60 * 1000;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'];

export default function usePresence() {
    const [status, setStatus] = useState('online');

    useEffect(() => {
        let lastActivity = Date.now();
        let current = 'online';

        function computeStatus() {
            const hidden = document.visibilityState === 'hidden';
            const idle = Date.now() - lastActivity > IDLE_AFTER_MS;
            return hidden || idle ? 'away' : 'online';
        }

        function beat() {
            current = computeStatus();
            setStatus(current);
            sendHeartbeat(current === 'online').catch(() => { })
        }
        function onActivity() {
            lastActivity = Date.now();
            if (current !== 'online') beat();
        }
        sendHeartbeat(true).catch(() => { });
        const interval = setInterval(beat, HEARTBEAT_MS);

        ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
        document.addEventListener('visibilitychange', beat);
        window.addEventListener('pagehide', sendOffline);

        return () => {
            clearInterval(interval);
            ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, onActivity));
            document.removeEventListener('visibilitychange', beat);
            window.removeEventListener('pagehide', sendOffline);
        };
    }, []);
    return status;
}