import { useEffect, useRef, useState, useCallback } from 'react';

const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
];

const DEFAULT_PROC = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: false,
};

function readSavedNum(key, min, max, fallback) {
    const raw = localStorage.getItem(key);
    if (raw === null || raw === '') return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function readSavedProc() {
    try {
        const raw = localStorage.getItem('loyana_mic_proc');
        if (!raw) return DEFAULT_PROC;
        const parsed = JSON.parse(raw);
        return {
            echoCancellation: typeof parsed?.echoCancellation === 'boolean' ? parsed.echoCancellation : true,
            noiseSuppression: typeof parsed?.noiseSuppression === 'boolean' ? parsed.noiseSuppression : true,
            autoGainControl: typeof parsed?.autoGainControl === 'boolean' ? parsed.autoGainControl : false,
        };
    } catch {
        return DEFAULT_PROC;
    }
}

const SPEAKING_THRESHOLD = 0.02;

function watchLevel(stream, onChange) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    ctx.resume().catch(() => { });
    const data = new Uint8Array(analyser.fftSize);
    let last = false;
    const timer = setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
        }
        const speaking = Math.sqrt(sum / data.length) > SPEAKING_THRESHOLD;
        if (speaking !== last) {
            last = speaking;
            onChange(speaking);
        }
    }, 120);
    return () => {
        clearInterval(timer);
        ctx.close().catch(() => { });
        onChange(false);
    };
}

export default function useVoiceChat({ socket, roomId, showToast }) {
    const [micOn, setMicOn] = useState(false);
    const [deafened, setDeafened] = useState(false);
    const [connection, setConnection] = useState('idle');
    const [speaking, setSpeaking] = useState({ local: false, remote: false });
    const [pingMs, setPingMs] = useState(null);

    const [micDevices, setMicDevices] = useState([]);
    const [selectedMicId, setSelectedMicId] = useState(() => localStorage.getItem('loyana_mic_device') || '');
    const [micGain, setMicGainState] = useState(() => readSavedNum('loyana_mic_gain', 0, 1.5, 1));
    const [voiceVolume, setVoiceVolumeState] = useState(() => readSavedNum('loyana_voice_vol', 0, 1, 1));
    const [micProcessing, setMicProcessingState] = useState(readSavedProc);

    const audioRef = useRef(null);
    const pcRef = useRef(null);
    const senderRef = useRef(null);
    const pendingCandidatesRef = useRef([]);
    const rawStreamRef = useRef(null);
    const rawTrackRef = useRef(null);
    const micTrackRef = useRef(null);
    const micProcRef = useRef(null);
    const micSourceNodeRef = useRef(null);
    const stopRemoteWatchRef = useRef(null);
    const stopLocalWatchRef = useRef(null);
    const micGainRef = useRef(micGain);

    useEffect(() => {
        micGainRef.current = micGain;
        if (micProcRef.current?.gainNode) {
            micProcRef.current.gainNode.gain.value = micGain;
        }
    }, [micGain]);

    useEffect(() => {
        const audio = new Audio();
        audio.autoplay = true;
        audio.volume = voiceVolume;
        audioRef.current = audio;
        return () => {
            audio.pause();
            audio.srcObject = null;
            audioRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (audioRef.current) audioRef.current.muted = deafened;
    }, [deafened]);

    useEffect(() => {
        if (audioRef.current) audioRef.current.volume = voiceVolume;
    }, [voiceVolume]);

    const refreshMicDevices = useCallback(async () => {
        if (!navigator.mediaDevices?.enumerateDevices) return [];
        try {
            const list = await navigator.mediaDevices.enumerateDevices();
            const inputs = list.filter((d) => d.kind === 'audioinput');
            setMicDevices(inputs);
            return inputs;
        } catch {
            return [];
        }
    }, []);

    useEffect(() => {
        if (!socket) return undefined;
        function sendSignal(data) {
            socket.emit('voice:signal', { roomId, data });
        }
        function closePeer() {
            if (pcRef.current) {
                pcRef.current.close();
                pcRef.current = null;
            }
            senderRef.current = null;
            pendingCandidatesRef.current = [];
            if (stopRemoteWatchRef.current) {
                stopRemoteWatchRef.current();
                stopRemoteWatchRef.current = null;
            }
            if (audioRef.current) audioRef.current.srcObject = null;
            setConnection('idle');
        }
        function createPeer(isOfferer) {
            closePeer();
            const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

            if (isOfferer) {
                const transceiver = pc.addTransceiver(micTrackRef.current || 'audio', {
                    direction: 'sendrecv',
                });
                senderRef.current = transceiver.sender;
            }
            pc.onicecandidate = (e) => {
                if (e.candidate) sendSignal({ candidate: e.candidate.toJSON() });
            };
            pc.ontrack = (e) => {
                const stream = e.streams[0] || new MediaStream([e.track]);
                if (audioRef.current) {
                    audioRef.current.srcObject = stream;
                    audioRef.current.play().catch(() => {
                        const resume = () => {
                            audioRef.current?.play().catch(() => { });
                            window.removeEventListener('pointerdown', resume);
                            window.removeEventListener('keydown', resume);
                        };
                        window.addEventListener('pointerdown', resume, { once: true });
                        window.addEventListener('keydown', resume, { once: true });
                    });
                }
                if (stopRemoteWatchRef.current) stopRemoteWatchRef.current();
                stopRemoteWatchRef.current = watchLevel(stream, (v) =>
                    setSpeaking((s) => ({ ...s, remote: v }))
                );
            };
            pc.onconnectionstatechange = () => {
                if (pcRef.current !== pc) return;
                setConnection(pc.connectionState);
                if (pc.connectionState === 'failed') {
                    showToast('Voice link failed: your network may block direct audio', 'error');
                }
            };
            pcRef.current = pc;
            return pc;
        }
        async function flushCandidates(pc) {
            const queued = pendingCandidatesRef.current;
            pendingCandidatesRef.current = [];
            for (const candidate of queued) {
                try {
                    await pc.addIceCandidate(candidate);
                } catch {
                    // ignore stale ICE candidate
                }
            }
        }
        async function startOffer() {
            const pc = createPeer(true);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendSignal({ description: { type: offer.type, sdp: offer.sdp } });
        }
        function handlePeers(payload) {
            if (Number(payload.roomId) !== Number(roomId)) return;
            if (payload.peerIds.length > 0) {
                startOffer().catch((err) => console.error('voice offer failed', err));
            }
        }
        async function handleSignal({ data }) {
            try {
                if (data.description) {
                    if (data.description.type === 'offer') {
                        const pc = createPeer(false);
                        await pc.setRemoteDescription(data.description);

                        const transceiver = pc.getTransceivers()[0];
                        if (transceiver) {
                            transceiver.direction = 'sendrecv';
                            senderRef.current = transceiver.sender;
                            if (micTrackRef.current) {
                                await transceiver.sender.replaceTrack(micTrackRef.current);
                            }
                        }
                        await flushCandidates(pc);
                        const answer = await pc.createAnswer();
                        await pc.setLocalDescription(answer);
                        sendSignal({ description: { type: answer.type, sdp: answer.sdp } });
                    } else if (data.description.type === 'answer' && pcRef.current) {
                        await pcRef.current.setRemoteDescription(data.description);
                        await flushCandidates(pcRef.current);
                    }
                } else if (data.candidate) {
                    const pc = pcRef.current;
                    if (pc && pc.remoteDescription) {
                        await pc.addIceCandidate(data.candidate);
                    } else {
                        pendingCandidatesRef.current.push(data.candidate);
                    }
                }
            } catch (err) {
                console.error('voice signaling error', err);
            }
        }
        function handlePeerLeft() {
            setSpeaking((s) => ({ ...s, remote: false }));
            closePeer();
        }
        function handleRemoteSpeaking({ speaking: isTalking }) {
            setSpeaking((s) => ({ ...s, remote: Boolean(isTalking) }));
        }
        socket.on('voice:peers', handlePeers);
        socket.on('voice:signal', handleSignal);
        socket.on('voice:peer-left', handlePeerLeft);
        socket.on('voice:speaking', handleRemoteSpeaking);
        return () => {
            socket.off('voice:peers', handlePeers);
            socket.off('voice:signal', handleSignal);
            socket.off('voice:peer-left', handlePeerLeft);
            socket.off('voice:speaking', handleRemoteSpeaking);
            closePeer();
        };
    }, [socket, roomId, showToast]);

    useEffect(() => {
        return () => {
            if (rawStreamRef.current) {
                rawStreamRef.current.getTracks().forEach((t) => t.stop());
            }
            if (micProcRef.current?.ctx) {
                micProcRef.current.ctx.close().catch(() => { });
                micProcRef.current = null;
            }
            if (stopLocalWatchRef.current) stopLocalWatchRef.current();
        };
    }, []);

    useEffect(() => {
        if (connection !== 'connected') return undefined;
        const timer = setInterval(async () => {
            const pc = pcRef.current;
            if (!pc) return;
            try {
                const stats = await pc.getStats();
                stats.forEach((report) => {
                    if (report.type === 'candidate-pair' && report.state === 'succeeded' && typeof report.currentRoundTripTime === 'number') {
                        setPingMs(Math.round(report.currentRoundTripTime * 1000));
                    }
                });
            } catch {
                // ignore transient stats error
            }
        }, 2000);
        return () => clearInterval(timer);
    }, [connection]);

    const openProcessedMic = useCallback(async (deviceId, procFlags, enabledState) => {
        const audioConstraints = {
            echoCancellation: procFlags.echoCancellation,
            noiseSuppression: procFlags.noiseSuppression,
            autoGainControl: procFlags.autoGainControl,
            ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        };
        const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        const rawTrack = stream.getAudioTracks()[0];

        if (rawStreamRef.current) {
            rawStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        rawStreamRef.current = stream;
        rawTrackRef.current = rawTrack;

        let pipeline = micProcRef.current;
        if (!pipeline) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            const ctx = new AudioCtx();
            const gainNode = ctx.createGain();
            gainNode.gain.value = micGainRef.current;
            const dest = ctx.createMediaStreamDestination();
            gainNode.connect(dest);
            pipeline = { ctx, gainNode, dest };
            micProcRef.current = pipeline;
        }

        if (micSourceNodeRef.current) {
            micSourceNodeRef.current.disconnect();
        }
        pipeline.ctx.resume().catch(() => { });
        const sourceNode = pipeline.ctx.createMediaStreamSource(stream);
        sourceNode.connect(pipeline.gainNode);
        micSourceNodeRef.current = sourceNode;

        const outTrack = pipeline.dest.stream.getAudioTracks()[0];
        outTrack.enabled = enabledState;
        micTrackRef.current = outTrack;

        if (stopLocalWatchRef.current) stopLocalWatchRef.current();
        stopLocalWatchRef.current = watchLevel(pipeline.dest.stream, (v) => {
            setSpeaking((s) => ({ ...s, local: v }));
            socket?.emit('voice:speaking', { roomId, speaking: v });
        });

        if (senderRef.current) {
            await senderRef.current.replaceTrack(outTrack);
        }
        await refreshMicDevices();
    }, [roomId, socket, refreshMicDevices]);

    const toggleMic = useCallback(async () => {
        if (micOn) {
            if (micTrackRef.current) micTrackRef.current.enabled = false;
            socket?.emit('voice:speaking', { roomId, speaking: false });
            setMicOn(false);
            return;
        }
        try {
            if (!micTrackRef.current) {
                await openProcessedMic(selectedMicId, micProcessing, true);
            } else {
                micTrackRef.current.enabled = true;
                micProcRef.current?.ctx.resume().catch(() => { });
            }
            setMicOn(true);
        } catch {
            showToast('Microphone blocked or unavailable: check your browser permissions', 'error');
        }
    }, [micOn, openProcessedMic, selectedMicId, micProcessing, showToast, roomId, socket]);

    const toggleDeafen = useCallback(() => setDeafened((d) => !d), []);

    const selectMicDevice = useCallback(async (nextId) => {
        setSelectedMicId(nextId);
        localStorage.setItem('loyana_mic_device', nextId);
        if (micTrackRef.current) {
            try {
                await openProcessedMic(nextId, micProcessing, micOn);
            } catch {
                showToast('Could not switch to that microphone', 'error');
            }
        }
    }, [openProcessedMic, micProcessing, micOn, showToast]);

    const setMicGain = useCallback((val) => {
        const clamped = Math.min(1.5, Math.max(0, Number(Number(val).toFixed(2))));
        setMicGainState(clamped);
        localStorage.setItem('loyana_mic_gain', String(clamped));
    }, []);

    const setVoiceVolume = useCallback((val) => {
        const clamped = Math.min(1, Math.max(0, Number(Number(val).toFixed(2))));
        setVoiceVolumeState(clamped);
        localStorage.setItem('loyana_voice_vol', String(clamped));
    }, []);

    const toggleMicProcessing = useCallback(async (key) => {
        const next = { ...micProcessing, [key]: !micProcessing[key] };
        setMicProcessingState(next);
        localStorage.setItem('loyana_mic_proc', JSON.stringify(next));
        if (rawTrackRef.current?.applyConstraints) {
            try {
                await rawTrackRef.current.applyConstraints({
                    echoCancellation: next.echoCancellation,
                    noiseSuppression: next.noiseSuppression,
                    autoGainControl: next.autoGainControl,
                });
            } catch {
                // fallback if device requires reopen
            }
        }
    }, [micProcessing]);

    return {
        micOn,
        deafened,
        toggleMic,
        toggleDeafen,
        connection,
        speaking,
        pingMs: connection === 'connected' ? pingMs : null,
        micDevices,
        selectedMicId,
        selectMicDevice,
        refreshMicDevices,
        micGain,
        setMicGain,
        voiceVolume,
        setVoiceVolume,
        micProcessing,
        toggleMicProcessing,
    };
}
