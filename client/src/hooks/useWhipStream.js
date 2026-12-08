import { useState, useRef, useEffect } from "react";

const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
];

export default function useWhipStream({ roomId, active }) {
    const [obsStream, setObsStream] = useState(null);
    const [obsStats, setObsStats] = useState(null);
    const pcRef = useRef(null);


    useEffect(() => {
        if (!active) return undefined;
        let cancelled = false;
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        pcRef.current = pc;
        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.addTransceiver('audio', { direction: 'recvonly' });

        const mediaStream = new MediaStream();
        pc.ontrack = (e) => {
            if (e.receiver) {
                if ('playoutDelayHint' in e.receiver) e.receiver.playoutDelayHint = 0;
                if ('jitterBufferTarget' in e.receiver) e.receiver.jitterBufferTarget = 0;
            }
            mediaStream.addTrack(e.track);
            if (!cancelled) setObsStream(new MediaStream(mediaStream.getTracks()));
        };

        async function connectWhep() {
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
            const res = await fetch(`/whip/room_${roomId}/whep`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/sdp' },
                body: pc.localDescription.sdp,
            });
            if (!res.ok) return;
            const answerSdp = await res.text();
            if (!cancelled) {
                await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
            }
        }
        connectWhep().catch(() => { });

        return () => {
            cancelled = true;
            pc.close();
            pcRef.current = null;
            setObsStream(null);
            setObsStats(null);
        }

    }, [roomId, active]);

    useEffect(() => {
        if (!active) return undefined;
        const timer = setInterval(async () => {
            const stats = await pcRef.current?.getStats();
            stats?.forEach((report) => {
                if (report.type === 'inbound-rtp' && report.kind === 'video') {
                    setObsStats({ width: report.frameWidth || 0, height: report.frameHeight || 0, fps: Math.round(report.framesPerSecond || 0) })
                }
            })
        }, 1500);
        return () => clearInterval(timer);
    }, [active])

    return { obsStream: active ? obsStream : null, obsStats: active ? obsStats : null };
}