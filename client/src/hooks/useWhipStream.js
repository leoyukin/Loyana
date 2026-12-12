import { useState, useRef, useEffect, useCallback } from "react";

const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
];

export default function useWhipStream({ roomId, active }) {
    const [obsStream, setObsStream] = useState(null);
    const [obsStats, setObsStats] = useState(null);
    const [reconnectNonce, setReconnectNonce] = useState(0);
    const pcRef = useRef(null);

    const reconnectObs = useCallback(() => {
        setObsStream(null);
        setObsStats(null);
        setReconnectNonce((n) => n + 1);
    }, []);

    useEffect(() => {
        if (!active) return undefined;
        let cancelled = false;
        let retryTimer = null;
        let disconnectTimer = null;
        let statsTimer = null;
        let whepResourceUrl = null;
        let reconnecting = false;

        let lastFramesDecoded = 0;
        let lastProgressAt = Date.now();

        function clearTimers() {
            if (retryTimer) {
                clearTimeout(retryTimer);
                retryTimer = null;
            }
            if (disconnectTimer) {
                clearTimeout(disconnectTimer);
                disconnectTimer = null;
            }
        }

        function closeCurrentSession() {
            clearTimers();
            if (pcRef.current) {
                pcRef.current.onconnectionstatechange = null;
                pcRef.current.oniceconnectionstatechange = null;
                pcRef.current.ontrack = null;
                pcRef.current.close();
                pcRef.current = null;
            }
            if (whepResourceUrl) {
                const url = whepResourceUrl;
                whepResourceUrl = null;
                fetch(url, { method: 'DELETE' }).catch(() => { });
            }
        }

        function scheduleReconnect(delayMs = 1000) {
            if (cancelled || reconnecting) return;
            reconnecting = true;
            closeCurrentSession();
            setObsStream(null);
            setObsStats(null);
            retryTimer = setTimeout(() => {
                reconnecting = false;
                if (!cancelled) startSession();
            }, delayMs);
        }

        async function startSession() {
            if (cancelled) return;
            closeCurrentSession();

            const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
            pcRef.current = pc;
            lastFramesDecoded = 0;
            lastProgressAt = Date.now();

            pc.addTransceiver('video', { direction: 'recvonly' });
            pc.addTransceiver('audio', { direction: 'recvonly' });

            const mediaStream = new MediaStream();
            let streamPublished = false;
            pc.ontrack = (e) => {
                if (!mediaStream.getTracks().some((t) => t.id === e.track.id)) {
                    mediaStream.addTrack(e.track);
                }
                lastProgressAt = Date.now();
                if (!cancelled && !streamPublished && mediaStream.getVideoTracks().length > 0) {
                    streamPublished = true;
                    setObsStream(mediaStream);
                }
            };

            function handleStateCheck() {
                if (cancelled || pcRef.current !== pc) return;
                const cState = pc.connectionState;
                const iState = pc.iceConnectionState;
                if (cState === 'connected' || iState === 'connected' || iState === 'completed') {
                    if (disconnectTimer) {
                        clearTimeout(disconnectTimer);
                        disconnectTimer = null;
                    }
                    return;
                }
                if (cState === 'failed' || iState === 'failed') {
                    scheduleReconnect(1000);
                    return;
                }
                if ((cState === 'disconnected' || iState === 'disconnected') && !disconnectTimer) {
                    disconnectTimer = setTimeout(() => {
                        disconnectTimer = null;
                        if (!cancelled && pcRef.current === pc && (pc.connectionState === 'disconnected' || pc.iceConnectionState === 'disconnected')) {
                            scheduleReconnect(500);
                        }
                    }, 4000);
                }
            }

            pc.onconnectionstatechange = handleStateCheck;
            pc.oniceconnectionstatechange = handleStateCheck;

            try {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);

                if (pc.iceGatheringState !== 'complete') {
                    await new Promise((resolve) => {
                        const timer = setTimeout(resolve, 1500);
                        pc.onicegatheringstatechange = () => {
                            if (pc.iceGatheringState === 'complete') {
                                clearTimeout(timer);
                                resolve();
                            }
                        };
                    });
                }
                if (cancelled || pcRef.current !== pc) return;

                const res = await fetch(`/whip/room_${roomId}/whep`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/sdp' },
                    body: pc.localDescription.sdp,
                });
                if (!res.ok) {
                    scheduleReconnect(2000);
                    return;
                }
                const loc = res.headers.get('location');
                if (loc) whepResourceUrl = loc;
                const answerSdp = await res.text();
                if (!cancelled && pcRef.current === pc) {
                    await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
                    lastProgressAt = Date.now();
                }
            } catch {
                scheduleReconnect(2000);
            }
        }

        function onVisibilityChange() {
            if (document.visibilityState === 'visible') {
                lastProgressAt = Date.now();
            }
        }
        document.addEventListener('visibilitychange', onVisibilityChange);

        startSession();

        statsTimer = setInterval(async () => {
            const pc = pcRef.current;
            if (!pc || cancelled) return;
            try {
                const stats = await pc.getStats();
                let sawVideoReport = false;
                stats?.forEach((report) => {
                    if (report.type === 'inbound-rtp' && report.kind === 'video') {
                        sawVideoReport = true;
                        const frames = report.framesDecoded || 0;
                        if (frames > lastFramesDecoded) {
                            lastFramesDecoded = frames;
                            lastProgressAt = Date.now();
                        }
                        setObsStats({
                            width: report.frameWidth || 0,
                            height: report.frameHeight || 0,
                            fps: Math.round(report.framesPerSecond || 0),
                        });
                    }
                });
                if (
                    sawVideoReport &&
                    lastFramesDecoded > 0 &&
                    pc.connectionState === 'connected' &&
                    document.visibilityState === 'visible' &&
                    Date.now() - lastProgressAt > 7500
                ) {
                    console.warn('[whep] stream stalled, reconnecting...');
                    scheduleReconnect(250);
                }
            } catch {
                //
            }
        }, 1500);

        return () => {
            cancelled = true;
            if (statsTimer) clearInterval(statsTimer);
            document.removeEventListener('visibilitychange', onVisibilityChange);
            closeCurrentSession();
            setObsStream(null);
            setObsStats(null);
        };
    }, [roomId, active, reconnectNonce]);

    return { obsStream: active ? obsStream : null, obsStats: active ? obsStats : null, reconnectObs };
}