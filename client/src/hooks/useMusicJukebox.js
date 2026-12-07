import { useState, useEffect, useRef, useCallback } from 'react';

const DEFAULT_JUKEBOX = {
    current: null,
    queue: [],
    playing: false,
    positionSec: 0,
    preset: 'clean',
    repeat: false,
    volume: 0.65,
    clockUpdatedAt: 0,
};

export default function useMusicJukebox({ socket, roomId, deafened }) {
    const [jukebox, setJukebox] = useState(DEFAULT_JUKEBOX);
    const [personalVolume, setPersonalVolumeState] = useState(() => {
        const raw = localStorage.getItem('loyana_music_personal_vol');
        if (raw === null || raw === '') return 1;
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? Math.min(1.5, Math.max(0, parsed)) : 1;
    });
    const [progressSec, setProgressSec] = useState(0);
    const [durationSec, setDurationSec] = useState(0);
    const audioRef = useRef(null);
    const graphRef = useRef(null);
    const loadedTrackIdRef = useRef(null);
    const lastClockStampRef = useRef(0);
    const socketRef = useRef(socket);
    const volTimerRef = useRef(null);

    useEffect(() => {
        socketRef.current = socket;
    }, [socket]);

    useEffect(() => {
        const audio = new Audio();
        audio.crossOrigin = 'anonymous';
        audio.onended = () => {
            if (loadedTrackIdRef.current) {
                socketRef.current?.emit('music:action', {
                    roomId,
                    type: 'ended',
                    trackId: loadedTrackIdRef.current,
                });
            }
        };
        audio.ontimeupdate = () => setProgressSec(audio.currentTime || 0);
        audio.onloadedmetadata = () => setDurationSec(Number.isFinite(audio.duration) ? audio.duration : 0);
        audioRef.current = audio;

        return () => {
            if (volTimerRef.current) clearTimeout(volTimerRef.current);
            audio.pause();
            audio.removeAttribute('src');
            audioRef.current = null;
            graphRef.current?.ctx.close().catch(() => { });
            graphRef.current = null;
            loadedTrackIdRef.current = null;
            lastClockStampRef.current = 0;
        };
    }, [roomId]);

    const ensureGraph = useCallback(() => {
        if (graphRef.current) return graphRef.current;
        if (!audioRef.current) return null;

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();

        const source = ctx.createMediaElementSource(audioRef.current);
        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        const gain = ctx.createGain();
        source.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(gain);
        gain.connect(ctx.destination);
        graphRef.current = { ctx, highpass, lowpass, gain };
        return graphRef.current;
    }, []);

    useEffect(() => {
        if (!socket) return undefined;
        function handleMusicState(next) {
            if (Number(next?.roomId) === Number(roomId)) {
                setJukebox(next);
            }
        }
        socket.on('music:state', handleMusicState);
        return () => socket.off('music:state', handleMusicState);
    }, [socket, roomId]);

    const currentTrackId = jukebox.current?.id || null;
    const currentAudioUrl = jukebox.current?.audioUrl || null;
    const isPlaying = Boolean(jukebox.playing);
    const targetPosSec = jukebox.positionSec || 0;
    const clockStamp = jukebox.clockUpdatedAt || 0;
    const preset = jukebox.preset || 'clean';
    const roomVolume = typeof jukebox.volume === 'number' ? jukebox.volume : 0.65;

    // Effect 1: Track loading, real transport clock sync, and play/pause
    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;
        if (!currentTrackId || !currentAudioUrl) {
            audio.pause();
            audio.removeAttribute('src');
            loadedTrackIdRef.current = null;
            lastClockStampRef.current = 0;
            return;
        }

        if (loadedTrackIdRef.current !== currentTrackId) {
            loadedTrackIdRef.current = currentTrackId;
            lastClockStampRef.current = clockStamp;
            audio.src = currentAudioUrl;
            audio.currentTime = targetPosSec;
        } else if (lastClockStampRef.current !== clockStamp) {
            lastClockStampRef.current = clockStamp;
            if (Math.abs(audio.currentTime - targetPosSec) > 0.85 || targetPosSec === 0) {
                audio.currentTime = targetPosSec;
            }
        }

        const graph = ensureGraph();
        if (isPlaying) {
            graph?.ctx.resume().catch(() => { });
            audio.play().catch(() => { });
        } else {
            audio.pause();
        }
    }, [currentTrackId, currentAudioUrl, isPlaying, targetPosSec, clockStamp, ensureGraph]);

    // Effect 2: Web Audio preset filters and two-stage gain (room * personal)
    useEffect(() => {
        const audio = audioRef.current;
        if (!audio || !currentTrackId) return;

        const graph = ensureGraph();
        const isBg = preset === 'bg';
        const isLofi = preset === 'lofi';
        audio.preservesPitch = !isLofi;
        audio.playbackRate = isLofi ? 0.93 : 1.0;

        if (graph) {
            graph.highpass.frequency.value = isLofi ? 150 : isBg ? 90 : 20;
            graph.lowpass.frequency.value = isBg ? 720 : isLofi ? 2400 : 20000;
            const trim = isBg ? 0.72 : isLofi ? 0.9 : 1.0;
            graph.gain.gain.value = deafened ? 0 : Math.min(1, roomVolume * personalVolume * trim);
        }
    }, [currentTrackId, preset, roomVolume, personalVolume, deafened, ensureGraph]);

    function sendAction(payload) {
        socketRef.current?.emit('music:action', { roomId, ...payload });
    }

    function setRoomVolume(nextVal) {
        const clamped = Math.min(1, Math.max(0, Number(Number(nextVal).toFixed(2))));
        setJukebox((prev) => ({ ...prev, volume: clamped }));
        if (volTimerRef.current) clearTimeout(volTimerRef.current);
        volTimerRef.current = setTimeout(() => {
            socketRef.current?.emit('music:action', { roomId, type: 'volume', volume: clamped });
        }, 60);
    }

    function setPersonalVolume(nextVal) {
        const clamped = Math.min(1.5, Math.max(0, Number(Number(nextVal).toFixed(2))));
        setPersonalVolumeState(clamped);
        localStorage.setItem('loyana_music_personal_vol', String(clamped));
    }

    return {
        jukebox,
        roomVolume,
        personalVolume,
        setRoomVolume,
        setPersonalVolume,
        progressSec: jukebox.current ? progressSec : 0,
        durationSec: jukebox.current ? (durationSec || jukebox.current.durationSec || 0) : 0,
        sendAction,
    };
}
