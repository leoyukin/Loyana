import { useEffect, useRef, useState } from 'react';
import { playSfx } from '../utils/sfx.js';

const YT_QUICK_REACTS = ['😂', '❤️', '🔥', '😭', '😮'];

let ytApiPromise = null;
function loadYouTubeApi() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (ytApiPromise) return ytApiPromise;

    ytApiPromise = new Promise((resolve) => {
        const prevReady = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            if (typeof prevReady === 'function') prevReady();
            resolve(window.YT);
        };
        if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
            const tag = document.createElement('script');
            tag.src = 'https://www.youtube.com/iframe_api';
            tag.async = true;
            document.head.appendChild(tag);
        }
    });
    return ytApiPromise;
}

// Compute live target seconds using the CLIENT'S own receivedAt clock (immune to VPS/client clock skew)
function computeTargetSec(st) {
    if (!st?.current) return 0;
    const base = Number.isFinite(st.positionSec) ? st.positionSec : 0;
    if (!st.playing) return Math.max(0, base);
    const elapsed = Math.max(0, (Date.now() - (st.receivedAt || Date.now())) / 1000);
    return Math.max(0, base + elapsed);
}

export default function YouTubeStage({
    roomId,
    socket,
    user,
    watchState,
    volume = 0.8,
    deafened = false,
}) {
    const mountRef = useRef(null);
    const playerRef = useRef(null);
    const playerReadyRef = useRef(false);
    const suppressUntilRef = useRef(0);
    const loadedItemIdRef = useRef(null);
    const pauseDebounceRef = useRef(null);
    const sawBufferRef = useRef(false);
    const forceSyncNextRef = useRef(false);
    const watchStateRef = useRef(watchState);
    const volumeRef = useRef(volume);
    const deafenedRef = useRef(deafened);

    const [urlDraft, setUrlDraft] = useState('');
    const [showQueue, setShowQueue] = useState(false);
    const [hudOpen, setHudOpen] = useState(false);
    const [floatingReacts, setFloatingReacts] = useState([]);
    const reactTimersRef = useRef([]);

    useEffect(() => {
        watchStateRef.current = watchState;
    }, [watchState]);

    useEffect(() => {
        volumeRef.current = volume;
        deafenedRef.current = deafened;
    }, [volume, deafened]);

    // Listen for live floating reactions over the video
    useEffect(() => {
        if (!socket) return undefined;
        function handleReaction(payload) {
            if (!payload?.emoji) return;
            const id = payload.id || `${Date.now()}-${Math.random()}`;
            const leftPct = 10 + Math.floor(Math.random() * 75);
            setFloatingReacts((prev) => [
                ...prev.slice(-11),
                { id, emoji: payload.emoji, username: payload.username, leftPct },
            ]);
            const t = setTimeout(() => {
                setFloatingReacts((prev) => prev.filter((item) => item.id !== id));
            }, 2600);
            reactTimersRef.current.push(t);
        }
        socket.on('yt:reaction', handleReaction);
        return () => {
            socket.off('yt:reaction', handleReaction);
            reactTimersRef.current.forEach((t) => clearTimeout(t));
            reactTimersRef.current = [];
        };
    }, [socket]);

    // Mount YouTube IFrame Player once for this session
    useEffect(() => {
        let destroyed = false;
        const hostEl = mountRef.current;

        loadYouTubeApi().then((YT) => {
            if (destroyed || !hostEl) return;
            const initial = watchStateRef.current;
            const initialVid = initial?.current?.videoId || '';
            const initialPos = computeTargetSec(initial);
            loadedItemIdRef.current = initial?.current?.id || null;

            const playerNode = document.createElement('div');
            hostEl.replaceChildren(playerNode);

            const player = new YT.Player(playerNode, {
                width: '100%',
                height: '100%',
                videoId: initialVid || undefined,
                playerVars: {
                    autoplay: initial?.playing ? 1 : 0,
                    start: Math.floor(initialPos),
                    rel: 0,
                    modestbranding: 1,
                    playsinline: 1,
                    origin: window.location.origin,
                },
                events: {
                    onReady: (e) => {
                        if (destroyed) return;
                        playerReadyRef.current = true;
                        suppressUntilRef.current = Date.now() + 2000;
                        e.target.setVolume(Math.round(volumeRef.current * 100));
                        if (deafenedRef.current) e.target.mute();
                        else e.target.unMute();

                        const st = watchStateRef.current;
                        if (!st?.current) return;
                        const livePos = computeTargetSec(st);

                        // Late joiner: watchState arrived after mount -> load directly at live second
                        if (loadedItemIdRef.current !== st.current.id) {
                            loadedItemIdRef.current = st.current.id;
                            if (st.playing) {
                                e.target.loadVideoById({ videoId: st.current.videoId, startSeconds: Math.floor(livePos) });
                            } else {
                                e.target.cueVideoById({ videoId: st.current.videoId, startSeconds: Math.floor(livePos) });
                            }
                            return;
                        }

                        // Avoid flushing initial buffer unless meaningfully off (> 3s)
                        const cur = typeof e.target.getCurrentTime === 'function' ? e.target.getCurrentTime() : 0;
                        if (Math.abs(cur - livePos) > 3) {
                            e.target.seekTo(livePos, true);
                        }
                        if (st.playing) e.target.playVideo();
                        else e.target.pauseVideo();
                    },
                    onStateChange: (e) => {
                        const st = watchStateRef.current;
                        if (!socket || !st?.current) return;
                        const YTState = window.YT?.PlayerState;
                        if (!YTState) return;

                        if (e.data === YTState.ENDED) {
                            if (pauseDebounceRef.current) clearTimeout(pauseDebounceRef.current);
                            socket.emit('yt:action', {
                                roomId,
                                type: 'ended',
                                itemId: st.current.id,
                            });
                            return;
                        }

                        // Scrubbing YouTube's scrubber fires PAUSED -> BUFFERING -> PLAYING.
                        // Cancel any pending pause when BUFFERING arrives so scrubs never pause the room!
                        if (e.data === YTState.BUFFERING) {
                            if (pauseDebounceRef.current) {
                                clearTimeout(pauseDebounceRef.current);
                                pauseDebounceRef.current = null;
                            }
                            sawBufferRef.current = true;
                            return;
                        }

                        if (Date.now() < suppressUntilRef.current) {
                            if (e.data === YTState.PLAYING) sawBufferRef.current = false;
                            return;
                        }

                        const lockedByOther =
                            st.hostOnly && st.hostId && Number(user.id) !== Number(st.hostId);
                        if (lockedByOther) {
                            suppressUntilRef.current = Date.now() + 1200;
                            if (st.playing) e.target.playVideo();
                            else e.target.pauseVideo();
                            return;
                        }

                        const curSec = typeof e.target.getCurrentTime === 'function' ? e.target.getCurrentTime() : 0;

                        if (e.data === YTState.PLAYING) {
                            if (pauseDebounceRef.current) {
                                clearTimeout(pauseDebounceRef.current);
                                pauseDebounceRef.current = null;
                            }
                            const wasScrub = sawBufferRef.current;
                            sawBufferRef.current = false;
                            const expected = computeTargetSec(st);
                            const drifted = Math.abs(curSec - expected) > 1.8;

                            if (!st.playing) {
                                socket.emit('yt:action', { roomId, type: 'play', positionSec: curSec });
                            } else if (wasScrub && drifted) {
                                // User scrubbed forward or backward on YouTube's timeline -> sync partner cleanly
                                socket.emit('yt:action', { roomId, type: 'seek', positionSec: curSec });
                            }
                        } else if (e.data === YTState.PAUSED) {
                            if (pauseDebounceRef.current) clearTimeout(pauseDebounceRef.current);
                            // Wait 380ms to confirm it's a real pause and not the start of a timeline scrub
                            pauseDebounceRef.current = setTimeout(() => {
                                pauseDebounceRef.current = null;
                                const latest = watchStateRef.current;
                                const p = playerRef.current;
                                if (!latest?.current || !p || Date.now() < suppressUntilRef.current) return;
                                const stateNow = typeof p.getPlayerState === 'function' ? p.getPlayerState() : -1;
                                if (stateNow !== YTState.PAUSED) return;
                                const pausedAt = typeof p.getCurrentTime === 'function' ? p.getCurrentTime() : curSec;
                                if (latest.playing || Math.abs(pausedAt - computeTargetSec(latest)) > 1.5) {
                                    socket.emit('yt:action', { roomId, type: 'pause', positionSec: pausedAt });
                                }
                            }, 380);
                        }
                    },
                },
            });
            playerRef.current = player;
        });

        // Re-sync cleanly when returning from a backgrounded tab
        function handleVisible() {
            if (!document.hidden && socket) {
                forceSyncNextRef.current = true;
                socket.emit('yt:sync', { roomId });
            }
        }
        document.addEventListener('visibilitychange', handleVisible);

        return () => {
            destroyed = true;
            if (pauseDebounceRef.current) clearTimeout(pauseDebounceRef.current);
            document.removeEventListener('visibilitychange', handleVisible);
            playerReadyRef.current = false;
            try {
                playerRef.current?.destroy?.();
            } catch {
                // ignore YT teardown errors
            }
            hostEl?.replaceChildren?.();
            playerRef.current = null;
        };
    }, [roomId, socket, user.id]);

    // Apply incoming server watchState updates to the YouTube player
    useEffect(() => {
        const player = playerRef.current;
        if (!playerReadyRef.current || !player || !watchState?.current) return;

        // If THIS tab triggered the play/pause/seek on YouTube directly, don't double-seek ourselves!
        if (watchState.actorSocketId && socket?.id && watchState.actorSocketId === socket.id) {
            return;
        }

        const targetPos = computeTargetSec(watchState);
        const force = forceSyncNextRef.current;
        forceSyncNextRef.current = false;

        if (loadedItemIdRef.current !== watchState.current.id) {
            suppressUntilRef.current = Date.now() + 2200;
            loadedItemIdRef.current = watchState.current.id;
            if (watchState.playing) {
                player.loadVideoById({ videoId: watchState.current.videoId, startSeconds: Math.floor(targetPos) });
            } else {
                player.cueVideoById({ videoId: watchState.current.videoId, startSeconds: Math.floor(targetPos) });
            }
            return;
        }

        const currentSec = typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
        const threshold = force ? 0.6 : 1.5;
        if (Math.abs(currentSec - targetPos) > threshold) {
            suppressUntilRef.current = Date.now() + 2000;
            player.seekTo(targetPos, true);
        }

        const ytState = typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1;
        const YTState = window.YT?.PlayerState;
        if (YTState) {
            if (watchState.playing && ytState !== YTState.PLAYING && ytState !== YTState.BUFFERING) {
                suppressUntilRef.current = Date.now() + 1400;
                player.playVideo();
            } else if (!watchState.playing && ytState === YTState.PLAYING) {
                suppressUntilRef.current = Date.now() + 1400;
                player.pauseVideo();
            }
        }
    }, [watchState, socket]);

    // Sync volume & deafen state from RoomSuite controls
    useEffect(() => {
        const player = playerRef.current;
        if (!playerReadyRef.current || !player) return;
        try {
            player.setVolume(Math.round(volume * 100));
            if (deafened) player.mute();
            else player.unMute();
        } catch {
            // ignore if player not ready
        }
    }, [volume, deafened]);

    const current = watchState?.current || null;
    const queue = watchState?.queue || [];
    const isHost = watchState?.hostId && Number(watchState.hostId) === Number(user.id);
    const controlsLocked = Boolean(watchState?.hostOnly && !isHost);

    function handleEnqueue(e) {
        e.preventDefault();
        const trimmed = urlDraft.trim();
        if (!trimmed || !socket) return;
        socket.emit('yt:enqueue', { roomId, url: trimmed });
        setUrlDraft('');
    }

    function sendAction(type, extra = {}) {
        if (!socket) return;
        socket.emit('yt:action', { roomId, type, ...extra });
    }

    function handleManualSync() {
        if (!socket) return;
        forceSyncNextRef.current = true;
        socket.emit('yt:sync', { roomId });
    }

    function sendReaction(emoji) {
        if (!socket) return;
        playSfx('react');
        socket.emit('yt:react', { roomId, emoji });
    }

    return (
        <div className="yt-stage-wrap">
            <div className="yt-player-shell">
                <div ref={mountRef} className="yt-iframe-host" />
                {!current && (
                    <div className="yt-empty-stage">
                        <div className="hub-badge">watch together // queue empty</div>
                        <p className="server-telemetry">paste a youtube link below to start watching together</p>
                    </div>
                )}
                {floatingReacts.length > 0 && (
                    <div className="yt-reactions-layer" aria-hidden="true">
                        {floatingReacts.map((r) => (
                            <span
                                key={r.id}
                                className="yt-float-react"
                                style={{ left: `${r.leftPct}%` }}
                            >
                                <span className="yt-float-emoji">{r.emoji}</span>
                                <span className="yt-float-user">@{r.username}</span>
                            </span>
                        ))}
                    </div>
                )}
            </div>

            <div className="yt-cinema-bar">
                <div className="yt-bar-top">
                    <div className="yt-now-meta">
                        <span className="yt-now-title" title={current?.title || 'Watch Together'}>
                            {current ? current.title : 'Ready for next video'}
                        </span>
                        {current && (
                            <span className="server-telemetry">
                                added by @{current.addedBy}
                                {watchState?.hostOnly ? ' · host locked' : ''}
                            </span>
                        )}
                    </div>
                    <div className="yt-bar-quick-mobile">
                        {current && (
                            <button
                                type="button"
                                disabled={controlsLocked}
                                className="tui-mini-btn"
                                onClick={() => sendAction('toggle')}
                                title={controlsLocked ? 'Locked to host' : watchState.playing ? 'Pause for room' : 'Play for room'}
                            >
                                {watchState.playing ? 'pause' : 'play'}
                            </button>
                        )}
                        <button
                            type="button"
                            className={`tui-mini-btn ${hudOpen ? 'icon-box-btn-active' : ''}`}
                            onClick={() => setHudOpen((prev) => {
                                if (prev) setShowQueue(false);
                                return !prev;
                            })}
                            title={hudOpen ? 'Hide Watch Together controls' : 'Show Watch Together controls'}
                            aria-expanded={hudOpen}
                        >
                            {hudOpen ? '▴' : '▾'}
                        </button>
                    </div>
                </div>

                <div className={`yt-cinema-controls ${hudOpen ? '' : 'yt-controls-collapsed'}`}>
                        {current && (
                            <>
                                <button
                                    type="button"
                                    disabled={controlsLocked}
                                    className="tui-mini-btn yt-desktop-only-btn"
                                    onClick={() => sendAction('toggle')}
                                    title={controlsLocked ? 'Locked to host' : watchState.playing ? 'Pause for room' : 'Play for room'}
                                >
                                    {watchState.playing ? 'pause' : 'play'}
                                </button>
                                <button
                                    type="button"
                                    disabled={controlsLocked}
                                    className="tui-mini-btn"
                                    onClick={() => sendAction('skip')}
                                    title={controlsLocked ? 'Locked to host' : 'Skip to next queued video'}
                                >
                                    skip
                                </button>
                                <button
                                    type="button"
                                    className="tui-mini-btn"
                                    onClick={handleManualSync}
                                    title="Snap to exact live room timestamp"
                                >
                                    sync
                                </button>
                            </>
                        )}
                        <div className="yt-quick-reacts">
                            {YT_QUICK_REACTS.map((em) => (
                                <button
                                    key={em}
                                    type="button"
                                    data-sfx="custom"
                                    className="yt-react-btn"
                                    onClick={() => sendReaction(em)}
                                    title={`Send live ${em} reaction`}
                                >
                                    {em}
                                </button>
                            ))}
                        </div>
                        {isHost && (
                            <button
                                type="button"
                                className={`tui-mini-btn ${watchState.hostOnly ? 'icon-box-btn-active' : ''}`}
                                onClick={() => sendAction('toggle_host_lock')}
                                title={watchState.hostOnly ? 'Unlock controls for everyone' : 'Lock playback controls to host only'}
                            >
                                {watchState.hostOnly ? 'locked' : 'co-ctrl'}
                            </button>
                        )}
                        <button
                            type="button"
                            className={`tui-mini-btn ${showQueue ? 'icon-box-btn-active' : ''}`}
                            onClick={() => setShowQueue((prev) => !prev)}
                        >
                            queue ({queue.length})
                        </button>
                        <button
                            type="button"
                            disabled={controlsLocked}
                            className="tui-mini-btn tui-danger"
                            onClick={() => socket?.emit('yt:stop', { roomId })}
                            title="Stop Watch Together"
                        >
                            stop
                        </button>
                </div>
            </div>

            {showQueue && (
                <div className="yt-queue-drawer">
                    <form className="yt-queue-form" onSubmit={handleEnqueue}>
                        <input
                            type="url"
                            className="retro-input yt-url-input"
                            placeholder="paste youtube link (watch, shorts, youtu.be)..."
                            value={urlDraft}
                            onChange={(e) => setUrlDraft(e.target.value)}
                        />
                        <button type="submit" className="tui-mini-btn">
                            + queue
                        </button>
                    </form>
                    {queue.length === 0 ? (
                        <div className="server-telemetry yt-queue-empty">no upcoming videos queued</div>
                    ) : (
                        <div className="yt-queue-list">
                            {queue.map((item, idx) => (
                                <div key={item.id} className="yt-queue-row">
                                    <img src={item.thumbnailUrl} alt="" className="yt-queue-thumb" />
                                    <div className="yt-queue-meta">
                                        <div className="yt-queue-title">{idx + 1}. {item.title}</div>
                                        <div className="server-telemetry">by @{item.addedBy}</div>
                                    </div>
                                    {!controlsLocked && (
                                        <button
                                            type="button"
                                            className="tui-mini-btn tui-danger"
                                            onClick={() => sendAction('remove', { itemId: item.id })}
                                            title="Remove from queue"
                                        >
                                            ×
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
