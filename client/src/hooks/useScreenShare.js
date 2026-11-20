import { useEffect, useRef, useState, useCallback } from 'react';

const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
];

export default function useScreenShare({ socket, roomId, showToast }) {
    const [localStream, setLocalStream] = useState(null);
    const [remoteStream, setRemoteStream] = useState(null);
    const [streamLabel, setStreamLabel] = useState('');
    const [fps, setFps] = useState(30);
    const [streamLowPower, setStreamLowPower] = useState(false);
    const [streamStats, setStreamStats] = useState(null);

    const localStreamRef = useRef(null);
    const outboundPcRef = useRef(null);
    const inboundPcRef = useRef(null);
    const outboundCandidatesRef = useRef([]);
    const inboundCandidatesRef = useRef([]);
    const fpsRef = useRef(30);
    const lowPowerRef = useRef(false);

    const closeOutbound = useCallback(() => {
        if (outboundPcRef.current) {
            outboundPcRef.current.close();
            outboundPcRef.current = null;
        }
        outboundCandidatesRef.current = [];
    }, []);

    const closeInbound = useCallback(() => {
        if (inboundPcRef.current) {
            inboundPcRef.current.close();
            inboundPcRef.current = null;
        }
        inboundCandidatesRef.current = [];
        setRemoteStream(null);
    }, []);

    const stopScreenShare = useCallback(() => {
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((t) => {
                t.onended = null;
                t.stop();
            });
            localStreamRef.current = null;
        }
        setLocalStream(null);
        setStreamLabel('');
        closeOutbound();

        if (socket) {
            socket.emit('stream:signal', { roomId, data: { stopped: true } });
            socket.emit('room:toggle_stream', { roomId, streaming: false });
        }
    }, [closeOutbound, roomId, socket]);

    const applyEncoderSettings = useCallback(async (targetFps, isLowPower) => {
        const effectiveFps = isLowPower ? 15 : targetFps;
        const stream = localStreamRef.current;
        const [videoTrack] = stream ? stream.getVideoTracks() : [];
        if (videoTrack) {

            videoTrack.contentHint = !isLowPower && effectiveFps >= 60 ? 'motion' : 'detail';
            try {
                await videoTrack.applyConstraints({
                    frameRate: { ideal: effectiveFps, max: effectiveFps },
                });
            } catch {
                //
            }
        }
        const pc = outboundPcRef.current;
        if (!pc) return;
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (!sender) return;
        try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) {
                params.encodings = [{}];
            }
            const is60 = !isLowPower && effectiveFps >= 60;
            params.encodings[0].maxFramerate = effectiveFps;
            params.encodings[0].scaleResolutionDownBy = isLowPower ? 1.5 : is60 ? 1.5 : 1;
            params.encodings[0].maxBitrate = isLowPower ? 1_200_000 : is60 ? 5_000_000 : 4_000_000;
            params.degradationPreference = isLowPower || is60 ? 'maintain-framerate' : 'maintain-resolution';
            await sender.setParameters(params);
        } catch (err) {
            console.warn('setParameters failed:', err);
        }
    }, []);
    const sendOffer = useCallback(async () => {
        const stream = localStreamRef.current;
        if (!socket || !stream) return;
        closeOutbound();
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        outboundPcRef.current = pc;
        for (const track of stream.getTracks()) {
            pc.addTrack(track, stream);
        }
        const videoTransceiver = pc.getTransceivers().find((t) => t.sender.track?.kind === 'video');
        if (videoTransceiver?.setCodecPreferences && RTCRtpSender.getCapabilities) {
            const codecs = RTCRtpSender.getCapabilities('video')?.codecs || [];
            const h264 = codecs.filter((c) => c.mimeType.toLowerCase() === 'video/h264');
            const others = codecs.filter((c) => c.mimeType.toLowerCase() !== 'video/h264');
            if (h264.length > 0) {
                try {
                    videoTransceiver.setCodecPreferences([...h264, ...others]);
                } catch {
                    // 
                }
            }
        }
        await applyEncoderSettings(fpsRef.current, lowPowerRef.current);
        pc.onicecandidate = (e) => {
            if (e.candidate) {
                socket.emit('stream:signal', {
                    roomId,
                    data: { target: 'inbound', candidate: e.candidate.toJSON() },
                });
            }
        };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('stream:signal', {
            roomId,
            data: { description: { type: offer.type, sdp: offer.sdp } },
        });
    }, [applyEncoderSettings, closeOutbound, roomId, socket]);
    const startScreenShare = useCallback(async (targetFps = fpsRef.current) => {
        if (!socket) return;
        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: {
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                    frameRate: { ideal: targetFps, max: 60 },
                },
                audio: true,
            });
            if (localStreamRef.current) {
                localStreamRef.current.getTracks().forEach((t) => {
                    t.onended = null;
                    t.stop();
                });
            }
            localStreamRef.current = stream;
            setLocalStream(stream);
            const [videoTrack] = stream.getVideoTracks();
            const label = videoTrack?.label || 'Screen Share';
            if (videoTrack) {
                setStreamLabel(label);
                videoTrack.onended = () => {
                    stopScreenShare();
                };
            }
            socket.emit('room:toggle_stream', { roomId, streaming: true, streamLabel: label });
            await sendOffer();
        } catch {
            showToast('Screen share cancelled or blocked', 'error');
        }
    }, [roomId, sendOffer, showToast, socket, stopScreenShare]);
    const changeFps = useCallback(async (nextFps) => {
        fpsRef.current = nextFps;
        lowPowerRef.current = false;
        setFps(nextFps);
        setStreamLowPower(false);
        if (!localStreamRef.current) return;
        await applyEncoderSettings(nextFps, false);
        showToast(`Stream FPS set to ${nextFps}`, 'success');
    }, [applyEncoderSettings, showToast]);
    const toggleStreamLowPower = useCallback(async () => {
        const next = !lowPowerRef.current;
        lowPowerRef.current = next;
        setStreamLowPower(next);
        if (!localStreamRef.current) return;
        await applyEncoderSettings(fpsRef.current, next);
        showToast(next ? 'Low Power Mode: 720p 15fps' : `High Quality: 1080p ${fpsRef.current}fps`, 'success');
    }, [applyEncoderSettings, showToast]);

    const toggleScreenShare = useCallback(() => {
        if (localStreamRef.current) {
            stopScreenShare();
        } else {
            startScreenShare(fps);
        }
    }, [fps, startScreenShare, stopScreenShare]);

    const changeStreamSource = useCallback(() => {
        startScreenShare(fps);
    }, [fps, startScreenShare]);

    useEffect(() => {
        if (!socket) return undefined;

        async function flushQueue(pc, queueRef) {
            const queued = queueRef.current;
            queueRef.current = [];
            for (const c of queued) {
                try {
                    await pc.addIceCandidate(c);
                } catch {
                    // 
                }
            }
        }

        function handleViewerJoined() {
            if (localStreamRef.current) {
                sendOffer().catch(() => { });
            }
        }

        async function handleSignal({ data }) {
            try {
                if (data.stopped) {
                    closeInbound();
                    return;
                }

                if (data.description) {
                    if (data.description.type === 'offer') {
                        closeInbound();
                        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
                        inboundPcRef.current = pc;

                        pc.onicecandidate = (e) => {
                            if (e.candidate) {
                                socket.emit('stream:signal', {
                                    roomId,
                                    data: { target: 'outbound', candidate: e.candidate.toJSON() },
                                });
                            }
                        };

                        pc.ontrack = (e) => {
                            const incoming = e.streams[0] || new MediaStream([e.track]);
                            setRemoteStream(incoming);
                        };

                        await pc.setRemoteDescription(data.description);
                        await flushQueue(pc, inboundCandidatesRef);
                        await applyEncoderSettings(fpsRef.current, lowPowerRef.current);

                        const answer = await pc.createAnswer();
                        await pc.setLocalDescription(answer);
                        socket.emit('stream:signal', {
                            roomId,
                            data: { description: { type: answer.type, sdp: answer.sdp } },
                        });
                    } else if (data.description.type === 'answer' && outboundPcRef.current) {
                        await outboundPcRef.current.setRemoteDescription(data.description);
                        await flushQueue(outboundPcRef.current, outboundCandidatesRef);
                        await applyEncoderSettings(fpsRef.current, lowPowerRef.current);
                    }
                } else if (data.candidate) {
                    const isForOutbound = data.target === 'outbound';
                    const pc = isForOutbound ? outboundPcRef.current : inboundPcRef.current;
                    const queueRef = isForOutbound ? outboundCandidatesRef : inboundCandidatesRef;

                    if (pc && pc.remoteDescription) {
                        await pc.addIceCandidate(data.candidate);
                    } else {
                        queueRef.current.push(data.candidate);
                    }
                }
            } catch (err) {
                console.error('stream signaling error', err);
            }
        }

        function handlePeerLeft() {
            closeInbound();
        }

        socket.on('stream:viewer-joined', handleViewerJoined);
        socket.on('stream:signal', handleSignal);
        socket.on('stream:peer-left', handlePeerLeft);

        return () => {
            socket.off('stream:viewer-joined', handleViewerJoined);
            socket.off('stream:signal', handleSignal);
            socket.off('stream:peer-left', handlePeerLeft);
            closeInbound();
            closeOutbound();
        };
    }, [closeInbound, closeOutbound, roomId, sendOffer, socket, applyEncoderSettings]);

    useEffect(() => {
        return () => {
            if (localStreamRef.current) {
                localStreamRef.current.getTracks().forEach((t) => t.stop());
                localStreamRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!localStream && !remoteStream) return undefined;
        const timer = setInterval(async () => {
            const pc = inboundPcRef.current || outboundPcRef.current;
            const targetType = inboundPcRef.current ? 'inbound-rtp' : 'outbound-rtp';
            if (!pc) return;
            try {
                const stats = await pc.getStats();
                stats.forEach((report) => {
                    if (report.type === targetType && report.kind === 'video') {
                        if (report.frameHeight || report.framesPerSecond != null) {
                            setStreamStats({
                                width: report.frameWidth || 0,
                                height: report.frameHeight || 0,
                                fps: Math.round(report.framesPerSecond || 0),
                            });
                        }
                    }
                });
            } catch {
                // 
            }
        }, 1500);
        return () => clearInterval(timer);
    }, [localStream, remoteStream]);

    return {
        localStream,
        remoteStream,
        streamLabel,
        fps,
        changeFps,
        toggleScreenShare,
        changeStreamSource,
        stopScreenShare,
        streamLowPower,
        toggleStreamLowPower,
        streamStats: (localStream || remoteStream) ? streamStats : null,
    };
}