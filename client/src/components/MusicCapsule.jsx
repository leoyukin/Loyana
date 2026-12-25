import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { uploadRoomMusicFile, queueRoomMusicUrl } from '../api/rooms.js';
import useMusicJukebox from '../hooks/useMusicJukebox.js';
import { MusicIcon, RepeatIcon } from './Icons.jsx';

const PRESET_ORDER = ['clean', 'bg', 'lofi'];

function formatMmSs(totalSec) {
    const safe = Math.max(0, Math.floor(totalSec || 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function MarqueeText({ text, className }) {
    const wrapRef = useRef(null);
    const measureRef = useRef(null);
    const [overflows, setOverflows] = useState(false);

    useEffect(() => {
        const el = wrapRef.current;
        const inner = measureRef.current;
        if (!el || !inner) return undefined;
        const check = () => {
            setOverflows(inner.scrollWidth > el.clientWidth + 2);
        };
        check();
        const ro = new ResizeObserver(check);
        ro.observe(el);
        return () => ro.disconnect();
    }, [text]);

    return (
        <div
            ref={wrapRef}
            className={`${className} ${overflows ? 'macos-marquee-mask' : ''}`}
            title={text}
        >
            <span ref={measureRef} className="macos-marquee-measure">
                {text}
            </span>
            {overflows ? (
                <div className="macos-marquee-track">
                    <span>{text}</span>
                    <span aria-hidden="true">{text}</span>
                </div>
            ) : (
                text
            )}
        </div>
    );
}

export default function MusicCapsule({ roomId, socket, deafened, showToast, disabled = false, onPlayingChange }) {
    const {
        jukebox,
        roomVolume,
        personalVolume,
        setRoomVolume,
        setPersonalVolume,
        progressSec,
        durationSec,
        sendAction,
    } = useMusicJukebox({ socket, roomId, deafened });

    const [minimized, setMinimized] = useState(true);
    const [showQueue, setShowQueue] = useState(false);
    const [volMode, setVolMode] = useState('my');
    const [linkInput, setLinkInput] = useState('');
    const [loadingTrack, setLoadingTrack] = useState(false);

    useEffect(() => {
        onPlayingChange?.(Boolean(jukebox.playing));
    }, [jukebox.playing, onPlayingChange]);

    function handleCyclePreset() {
        const idx = PRESET_ORDER.indexOf(jukebox.preset || 'clean');
        const nextPreset = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
        sendAction({ type: 'preset', preset: nextPreset });
    }

    async function handleQueueLink(e) {
        e.preventDefault();
        const url = linkInput.trim();
        if (!url || loadingTrack) return;
        setLoadingTrack(true);
        try {
            await queueRoomMusicUrl(roomId, url);
            setLinkInput('');
            showToast('Added track to jukebox', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setLoadingTrack(false);
        }
    }

    async function handleUploadAudio(e) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || loadingTrack) return;
        setLoadingTrack(true);
        try {
            await uploadRoomMusicFile(roomId, file);
            showToast('Uploaded audio to jukebox', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setLoadingTrack(false);
        }
    }

    const maxSec = Math.max(1, Math.round(durationSec));
    const clampedSec = Math.min(Math.round(progressSec), maxSec);

    return (
        <div
            className={`macos-jukebox-wrap ${disabled ? 'macos-jukebox-disabled' : ''}`}
            title={disabled ? 'Stop Watch Together to use the Jukebox' : undefined}
        >
            {minimized || disabled ? (
                <div className="macos-player-mini">
                    <div className="macos-art macos-art-mini">
                        {jukebox.current?.artworkUrl ? (
                            <img src={jukebox.current.artworkUrl} alt="" />
                        ) : (
                            <MusicIcon size={12} />
                        )}
                    </div>
                    <MarqueeText
                        className="macos-mini-title"
                        text={disabled ? 'jukebox · disabled' : jukebox.current ? jukebox.current.title : 'jukebox'}
                    />
                    <button
                        type="button"
                        disabled={disabled}
                        className="macos-mini-chip"
                        onClick={() => (jukebox.current ? sendAction({ type: 'toggle' }) : setShowQueue(true))}
                        title={disabled ? 'Disabled during Watch Together' : jukebox.current ? 'Play / Pause' : 'Open Queue'}
                    >
                        {jukebox.playing ? '❚❚' : '▶'}
                    </button>
                    <button
                        type="button"
                        disabled={disabled}
                        className="macos-mini-chip"
                        onClick={() => setShowQueue((prev) => !prev)}
                        title={disabled ? 'Disabled during Watch Together' : 'Open Queue & Paste Link'}
                    >
                        ♫ {jukebox.queue.length}
                    </button>
                    <button
                        type="button"
                        disabled={disabled}
                        className="macos-min-btn"
                        onClick={() => setMinimized(false)}
                        title={disabled ? 'Disabled during Watch Together' : 'Expand Music Player'}
                    >
                        +
                    </button>
                </div>
            ) : (
                <div className="macos-player">
                    <div className="macos-top">
                        <div className="macos-art">
                            {jukebox.current?.artworkUrl ? (
                                <img src={jukebox.current.artworkUrl} alt="" />
                            ) : (
                                <MusicIcon size={16} />
                            )}
                        </div>
                        <div className="macos-meta">
                            <MarqueeText
                                className="macos-title"
                                text={jukebox.current ? jukebox.current.title : 'loyana jukebox'}
                            />
                            <div className="macos-artist">
                                {jukebox.current
                                    ? `@${jukebox.current.addedBy} · ${jukebox.current.sourceType}`
                                    : 'click ♫ to queue link or file'}
                            </div>
                        </div>
                        <button
                            type="button"
                            className="macos-min-btn"
                            onClick={() => setMinimized(true)}
                            title="Minimize Player"
                        >
                            −
                        </button>
                    </div>

                    <div className="macos-scrubber-row">
                        <span className="macos-time">{formatMmSs(clampedSec)}</span>
                        <input
                            type="range"
                            className="macos-scrubber"
                            min={0}
                            max={maxSec}
                            value={clampedSec}
                            disabled={!jukebox.current}
                            onChange={(e) => sendAction({ type: 'seek', positionSec: Number(e.target.value) })}
                            title="Seek track"
                        />
                        <span className="macos-time">{formatMmSs(durationSec)}</span>
                    </div>

                    <div className="macos-controls">
                        <button
                            type="button"
                            className={`macos-ctl-btn ${jukebox.repeat ? 'macos-ctl-active' : ''}`}
                            onClick={() => sendAction({ type: 'repeat' })}
                            title={jukebox.repeat ? 'Repeat On' : 'Repeat Off'}
                        >
                            <RepeatIcon size={13} />
                        </button>
                        <button
                            type="button"
                            className="macos-ctl-btn"
                            onClick={() => sendAction({ type: 'seek', positionSec: 0 })}
                            disabled={!jukebox.current}
                            title="Restart Track"
                        >
                            ⏮
                        </button>
                        <button
                            type="button"
                            className="macos-play-btn"
                            onClick={() => (jukebox.current ? sendAction({ type: 'toggle' }) : setShowQueue(true))}
                            title={jukebox.current ? (jukebox.playing ? 'Pause' : 'Play') : 'Open Queue'}
                        >
                            {jukebox.playing ? '❚❚' : '▶'}
                        </button>
                        <button
                            type="button"
                            className="macos-ctl-btn"
                            onClick={() => sendAction({ type: 'skip' })}
                            disabled={!jukebox.current && jukebox.queue.length === 0}
                            title="Skip Track"
                        >
                            ⏭
                        </button>
                        <button
                            type="button"
                            className={`macos-ctl-btn ${showQueue || jukebox.queue.length > 0 ? 'macos-ctl-active' : ''}`}
                            onClick={() => setShowQueue((prev) => !prev)}
                            title={`Queue (${jukebox.queue.length}/15)`}
                        >
                            ♫{jukebox.queue.length > 0 ? jukebox.queue.length : ''}
                        </button>
                    </div>

                    <div className="macos-footer">
                        <button
                            type="button"
                            className="macos-fx-pill"
                            onClick={handleCyclePreset}
                            title="Cycle audio filter (clean -> bg -> lofi)"
                        >
                            fx: {jukebox.preset || 'clean'}
                        </button>
                        <div className="macos-vol-wrap">
                            <button
                                type="button"
                                className={`macos-fx-pill macos-vol-mode ${volMode === 'room' ? 'macos-ctl-active' : ''}`}
                                onClick={() => setVolMode((m) => (m === 'my' ? 'room' : 'my'))}
                                title="Switch slider between Personal (my) and Synced Room (rm) volume"
                            >
                                {volMode === 'room' ? 'rm' : 'my'}
                            </button>
                            <input
                                type="range"
                                className="macos-vol-slider"
                                min={0}
                                max={volMode === 'room' ? 1 : 1.5}
                                step={volMode === 'room' ? 0.02 : 0.05}
                                value={volMode === 'room' ? roomVolume : personalVolume}
                                onChange={(e) => (
                                    volMode === 'room'
                                        ? setRoomVolume(Number(e.target.value))
                                        : setPersonalVolume(Number(e.target.value))
                                )}
                                title={`My Ears: ${Math.round(personalVolume * 100)}% · Room Vibe: ${Math.round(roomVolume * 100)}%`}
                            />
                            <span className="macos-vol-pct">
                                {Math.round((volMode === 'room' ? roomVolume : personalVolume) * 100)}%
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {showQueue && !disabled && createPortal(
                <div className="modal-backdrop" onClick={() => setShowQueue(false)}>
                    <div
                        className="tui-modal suite-settings-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="notif-header">
                            <span className="hub-badge">[jukebox_queue // {jukebox.queue.length}/15]</span>
                            <button
                                type="button"
                                className="icon-box-btn suite-close-btn"
                                onClick={() => setShowQueue(false)}
                                title="Close Queue"
                            >
                                ×
                            </button>
                        </div>

                        <form className="jukebox-link-form" onSubmit={handleQueueLink}>
                            <input
                                type="text"
                                className="retro-input suite-invite-input"
                                placeholder="paste youtube, spotify, or apple music url..."
                                value={linkInput}
                                onChange={(e) => setLinkInput(e.target.value)}
                                disabled={loadingTrack}
                            />
                            <button
                                type="submit"
                                className="switch-mode-btn jukebox-link-btn"
                                disabled={loadingTrack}
                            >
                                {loadingTrack ? '...' : '+ link'}
                            </button>
                        </form>

                        <label className={`switch-mode-btn jukebox-upload-btn ${loadingTrack ? '' : 'clickable'}`}>
                            {loadingTrack
                                ? 'extracting audio...'
                                : '+ upload audio (.mp3 / .flac / .wav / .m4a)'}
                            <input
                                type="file"
                                accept=".mp3,.wav,.ogg,.flac,.m4a,.webm,.aac,audio/*"
                                onChange={handleUploadAudio}
                                disabled={loadingTrack}
                                hidden
                            />
                        </label>

                        <div className="jukebox-mixer-box">
                            <div className="jukebox-mixer-row">
                                <span className="jukebox-mixer-label">room vibe · synced</span>
                                <input
                                    type="range"
                                    className="macos-scrubber"
                                    min={0}
                                    max={1}
                                    step={0.02}
                                    value={roomVolume}
                                    onChange={(e) => setRoomVolume(Number(e.target.value))}
                                    title="Shared baseline volume for everyone in the room"
                                />
                                <span className="macos-vol-pct">{Math.round(roomVolume * 100)}%</span>
                            </div>
                            <div className="jukebox-mixer-row">
                                <span className="jukebox-mixer-label">my ears · local</span>
                                <input
                                    type="range"
                                    className="macos-scrubber"
                                    min={0}
                                    max={1.5}
                                    step={0.05}
                                    value={personalVolume}
                                    onChange={(e) => setPersonalVolume(Number(e.target.value))}
                                    title="Personal volume multiplier saved on this device"
                                />
                                <span className="macos-vol-pct">{Math.round(personalVolume * 100)}%</span>
                            </div>
                        </div>

                        <div className="jukebox-queue-list">
                            {jukebox.current && (
                                <div className="jukebox-queue-item jukebox-queue-now">
                                    <div className="macos-art macos-art-mini">
                                        {jukebox.current.artworkUrl ? (
                                            <img src={jukebox.current.artworkUrl} alt="" />
                                        ) : (
                                            <MusicIcon size={12} />
                                        )}
                                    </div>
                                    <div className="jukebox-queue-meta">
                                        <div className="macos-title">{jukebox.current.title}</div>
                                        <div className="macos-artist">now playing · @{jukebox.current.addedBy}</div>
                                    </div>
                                    <button
                                        type="button"
                                        className="switch-mode-btn suite-obs-mini-btn"
                                        onClick={() => sendAction({ type: 'skip' })}
                                        title="Skip current track"
                                    >
                                        skip
                                    </button>
                                </div>
                            )}

                            {jukebox.queue.length > 0 ? (
                                jukebox.queue.map((item, idx) => (
                                    <div key={item.id} className="jukebox-queue-item">
                                        <span className="jukebox-queue-idx">{idx + 1}.</span>
                                        <div className="jukebox-queue-meta">
                                            <div className="macos-title">{item.title}</div>
                                            <div className="macos-artist">@{item.addedBy} · {item.sourceType}</div>
                                        </div>
                                        <button
                                            type="button"
                                            className="switch-mode-btn suite-obs-mini-btn suite-delete-btn"
                                            onClick={() => sendAction({ type: 'remove', trackId: item.id })}
                                            title="Remove from queue"
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))
                            ) : (
                                !jukebox.current && (
                                    <div className="notif-empty">
                                        queue is empty — drop a link or audio file
                                    </div>
                                )
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
