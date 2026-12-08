import { useEffect, useState } from "react";
import { sendHeartbeat } from "../api/presence.js";
const HEARTBEAT_MS = 12 * 1000;
const IDLE_AFTER_MS = 5 * 60 * 1000;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'];
export default function usePresence() {
    const [status, setStatus] = useState('online');
    useEffect(() => {
        let lastActivity = Date.now();
        let current = 'online';
        function computeStatus() {
            return Date.now() - lastActivity > IDLE_AFTER_MS ? 'away' : 'online';
        }
        function beat() {
            current = computeStatus();
            setStatus(current);
            sendHeartbeat(current === 'online').catch(() => { });
        }
        function onActivity() {
            lastActivity = Date.now();
            if (current !== 'online') beat();
        }
        function onVisibilityChange() {
            if (document.visibilityState === 'visible') onActivity();
        }
        sendHeartbeat(true).catch(() => { });
        const interval = setInterval(beat, HEARTBEAT_MS);
        ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => {
            clearInterval(interval);
            ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, onActivity));
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, []);
    return status;
}