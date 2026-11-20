import { useState, useEffect, useRef } from 'react';
import {
    inviteToRoom,
    deleteRoom,
    getRoomMessages,
    getStickers,
    uploadSticker,
    deleteSticker,
} from '../api/rooms.js';
import LoadingDots from './LoadingDots.jsx';
import useVoiceChat from '../hooks/useVoiceChat.js';
import useScreenShare from "../hooks/useScreenShare.js";
import { TvIcon, MicIcon, HeadphonesIcon, SendIcon, MouseIcon, MenuIcon, ChatIcon, MaximizeIcon, TrashIcon, GhostIcon } from './Icons.jsx';
function parseSqliteDate(isoString) {
    if (!isoString) return new Date();
    const normalized = isoString.includes('T')
        ? isoString
        : `${isoString.replace(' ', 'T')}Z`;
    return new Date(normalized);
}



function formatDateLabel(isoString) {
    const msgDate = parseSqliteDate(isoString);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (msgDate.toDateString() === today.toDateString()) return 'Today';
    if (msgDate.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return msgDate.toLocaleDateString();
}
function formatTime(isoString) {
    const d = parseSqliteDate(isoString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function StreamVideo({ stream, muted = false, volume = 1, className = '' }) {
    const videoRef = useRef(null);
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream || null;
        if (!stream) return;
        video.muted = muted;
        video.play().catch(() => {

            video.muted = true;
            video.play().catch(() => { });
            if (!muted) {
                const unmuteOnClick = () => {
                    if (videoRef.current) videoRef.current.muted = false;
                };
                window.addEventListener('pointerdown', unmuteOnClick, { once: true });
            }
        });
    }, [stream, muted]);
    useEffect(() => {
        if (videoRef.current) {
            videoRef.current.volume = volume;
        }
    }, [volume]);
    return <video ref={videoRef} autoPlay playsInline muted={muted} className={className} />;
}
export default function RoomSuite({
    room,
    user,
    myStatus,
    socket,
    onLeaveRoom,
    onRoomDeleted,
    onOpenProfile,
    showToast,
}) {
    const [liveState, setLiveState] = useState({
        mode: 'idle',
        controllerId: null,
        activeUsers: [],
    });
    const [messages, setMessages] = useState([]);
    const [chatText, setChatText] = useState('');
    const [inviteUsername, setInviteUsername] = useState('');
    const [stickers, setStickers] = useState([]);
    const [deleteMode, setDeleteMode] = useState(false);
    const [showStickerTray, setShowStickerTray] = useState(false);
    const [mobileDrawer, setMobileDrawer] = useState(null);
    const remoteStreamer = liveState.activeUsers.find((u) => u.id !== user.id && u.streaming);
    const amIStreaming = liveState.activeUsers.some((u) => u.id === user.id && u.streaming);
    const isHoldingNeko = liveState.mode === 'neko' && liveState.controllerId === user.id;
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [showSelfPip, setShowSelfPip] = useState(true);
    const [hidePreview, setHidePreview] = useState(false);
    const [lowPowerMode, setLowPowerMode] = useState(false);
    const [virtualUrl, setVirtualUrl] = useState('https://loyana.xyz/watch-party');
    const [remoteCursor, setRemoteCursor] = useState({ x: 50, y: 50, username: '' });
    const chatFeedRef = useRef(null);
    const isOwner = room.ownerId === user.id;
    const canUseNeko = user.role === 'admin' || user.role === 'trusted';
    const controllerUser = liveState.activeUsers.find((u) => u.id === liveState.controllerId);
    const { micOn, deafened, toggleMic, toggleDeafen, connection, speaking } = useVoiceChat({
        socket,
        roomId: room.id,
        showToast,
    });
    const {
        localStream,
        remoteStream,
        streamLabel,
        fps,
        changeFps,
        streamLowPower,
        toggleStreamLowPower,
        toggleScreenShare,
        changeStreamSource,
        stopScreenShare,
        streamStats,
    } = useScreenShare({
        socket,
        roomId: room.id,
        showToast,
    });
    const [swapStreams, setSwapStreams] = useState(false);
    const [mediaVolume, setMediaVolume] = useState(0.8);
    const viewportRef = useRef(null);
    useEffect(() => {
        let cancelled = false;
        getRoomMessages(room.id)
            .then((data) => {
                if (!cancelled) setMessages(data.messages);
            })
            .catch(() => { });
        getStickers()
            .then((data) => {
                if (!cancelled) setStickers(data.stickers);
            })
            .catch(() => { });
        if (socket) {
            socket.emit('room:join', { roomId: room.id });
            function handleRoomState(state) {
                if (Number(state.roomId) === Number(room.id)) {
                    setLiveState(state);
                }
            }
            function handleChatMessage(msg) {
                if (Number(msg.roomId) === Number(room.id)) {
                    setMessages((prev) => [...prev, msg]);
                }
            }
            function handleRoomNotice(payload) {
                if (payload?.message) showToast(payload.message, 'success');
            }
            function handleRemoteCursor(payload) {
                setRemoteCursor(payload);
            }
            function handleRoomError(payload) {
                if (payload?.error) showToast(payload.error, 'error');
            }
            function handleMessageDeleted({ id, deletedAt }) {
                setMessages((prev) =>
                    prev.map((m) =>
                        m.id === id
                            ? { ...m, content: null, stickerUrl: null, deletedAt }
                            : m
                    )
                );
            }
            socket.on('room:state', handleRoomState);
            socket.on('chat:message', handleChatMessage);
            socket.on('room:notice', handleRoomNotice);
            socket.on('neko:cursor', handleRemoteCursor);
            socket.on('room:error', handleRoomError);
            socket.on('chat:message_deleted', handleMessageDeleted);
            return () => {
                cancelled = true;
                socket.emit('room:leave');
                socket.off('room:state', handleRoomState);
                socket.off('chat:message', handleChatMessage);
                socket.off('room:notice', handleRoomNotice);
                socket.off('neko:cursor', handleRemoteCursor);
                socket.off('room:error', handleRoomError);
                socket.off('chat:message_deleted', handleMessageDeleted);
            };
        }
        return () => {
            cancelled = true;
        };
    }, [room.id, socket, showToast]);

    useEffect(() => {
        if (socket) {
            socket.emit('room:sync_presence');
        }
    }, [myStatus, socket]);
    useEffect(() => {
        if (chatFeedRef.current) {
            chatFeedRef.current.scrollTop = chatFeedRef.current.scrollHeight;
        }
    }, [messages.length]);
    async function handleInviteSubmit(e) {
        e.preventDefault();
        const target = inviteUsername.trim();
        if (!target) return;
        try {
            const data = await inviteToRoom(room.id, target);
            setInviteUsername('');
            showToast(data.message, 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    async function handleConfirmDeleteRoom() {
        try {
            await deleteRoom(room.id);
            showToast(`Deleted room "${room.name}"`, 'success');
            onRoomDeleted(room.id);
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    function handleSetMode(targetMode) {
        if (!socket) return;
        if (localStream) stopScreenShare();
        const nextMode = liveState.mode === targetMode ? 'idle' : targetMode;
        socket.emit('room:set_mode', { roomId: room.id, mode: nextMode });
    }

    function handleToggleStream() {
        if (liveState.mode === 'neko') {
            showToast('Stop Neko before starting a screen stream', 'error');
            return;
        }
        toggleScreenShare();
    }
    function handleTakeControl() {
        if (!socket) return;
        socket.emit('room:take_control', { roomId: room.id });
    }
    function handleViewportMouseMove(e) {
        if (liveState.mode !== 'neko' || !socket) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
        const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
        if (liveState.controllerId === user.id) {
            setRemoteCursor({ x, y, username: user.username });
            socket.emit('neko:cursor', { roomId: room.id, x, y });
        }
    }
    function handleSendChat(e) {
        e.preventDefault();
        const text = chatText.trim();
        if (!text || !socket) return;
        socket.emit('chat:send', { roomId: room.id, content: text });
        setChatText('');
    }
    function handleSendSticker(fileUrl) {
        if (!socket) return;
        socket.emit('chat:send', { roomId: room.id, stickerUrl: fileUrl });
        setShowStickerTray(false);
    }

    function handleDeleteMessage(messageId) {
        if (!socket) return;
        socket.emit('chat:delete', { messageId });
    }

    function toggleFullscreen() {
        if (!document.fullscreenElement) {
            viewportRef.current?.requestFullscreen?.().catch(() => { });
        } else {
            document.exitFullscreen?.();
        }
    }

    async function handleStickerUpload(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const data = await uploadSticker(file);
            setStickers((prev) => [data.sticker, ...prev]);
            showToast('Sticker added!', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    async function handleStickerDelete(stickerId, e) {
        e.stopPropagation();
        try {
            await deleteSticker(stickerId);
            setStickers((prev) => prev.filter((s) => s.id !== stickerId));
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    const mergedMembersMap = new Map();
    (room.members || []).forEach((m) => mergedMembersMap.set(m.id, m));
    liveState.activeUsers.forEach((u) => {
        mergedMembersMap.set(u.id, { ...(mergedMembersMap.get(u.id) || {}), ...u });
    });
    const mergedMembers = Array.from(mergedMembersMap.values());
    const memberSlots = [mergedMembers[0] || user, mergedMembers[1] || null];
    return (
        <div className={`suite-layout`}>
            {mobileDrawer && (
                <div className="suite-drawer-backdrop" onClick={() => setMobileDrawer(null)} />
            )}
            {/* LEFT COLUMN */}
            <aside className={`suite-left-col ${mobileDrawer === 'left' ? 'drawer-open' : ''}`}>
                <div className="suite-drawer-header">
                    <div className="suite-brand">
                        ● loyana // <span className="main_hub">suite</span>
                        <LoadingDots />
                    </div>
                    <button
                        type="button"
                        className="icon-box-btn suite-mobile-btn suite-close-btn"
                        onClick={() => setMobileDrawer(null)}
                        title="Close Menu"
                    >
                        ×
                    </button>
                </div>
                {/* Invite Someone Box */}
                {isOwner && (
                    <div className="suite-box">
                        <form className="suite-invite-row" onSubmit={handleInviteSubmit}>
                            <input
                                type="text"
                                className="retro-input suite-invite-input"
                                placeholder="invite someone"
                                value={inviteUsername}
                                onChange={(e) => setInviteUsername(e.target.value)}
                            />
                            <button type="submit" className="icon-box-btn suite-plus-btn" title="Send Room Invite">
                                +
                            </button>
                        </form>
                        <button
                            type="button"
                            className="switch-mode-btn suite-delete-btn"
                            onClick={() => setShowDeleteConfirm(true)}
                        >
                            delete room
                        </button>
                    </div>
                )}
                {/* Lounge Connection */}
                <div className="suite-section">
                    <div className="suite-section-title">Lounge Connection <span className="server-telemetry">· voice {connection}</span></div>
                    <div className="suite-roster">
                        {liveState.activeUsers.map((u) => {
                            const uStatus = u.id === user.id ? myStatus : (u.status || 'online');
                            const isSpeaking = u.id === user.id ? speaking.local : speaking.remote;
                            return (
                                <div key={u.id} className="suite-roster-card">
                                    <div className={`suite-roster-avatar ${isSpeaking ? 'speaking' : ''}`}>
                                        {u.avatarUrl ? (
                                            <img src={u.avatarUrl} alt="" className="avatar-img" />
                                        ) : (
                                            u.username.slice(0, 2).toUpperCase()
                                        )}
                                        <span className={`status-dot dot-${uStatus}`} />
                                    </div>
                                    <div className="suite-roster-meta">
                                        <div className="room-title suite-name-row">
                                            <span>{u.username}</span>
                                            {isSpeaking && (
                                                <span className="voice-eq" title="Speaking">
                                                    <i /><i /><i />
                                                </span>
                                            )}
                                        </div>
                                        <div className="server-telemetry">{u.activity}</div>
                                    </div>
                                    {liveState.mode === 'neko' && liveState.controllerId === u.id && (
                                        <span className="role-pill role-pill-online suite-ctrl-pill">CTRL</span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
                {/* Lounge Channels */}
                <div className="suite-section">
                    <div className="suite-section-title">Lounge Channels</div>
                    <button
                        type="button"
                        disabled={!canUseNeko}
                        className={`switch-mode-btn suite-channel-btn ${liveState.mode === 'neko' ? 'icon-box-btn-active' : ''}`}
                        onClick={() => handleSetMode('neko')}
                        title={canUseNeko ? 'Start or stop shared virtual browser' : 'Admin & Trusted only'}
                    >
                        {liveState.mode === 'neko' ? 'stop neko' : 'start neko'}
                    </button>
                    <button
                        type="button"
                        className={`switch-mode-btn suite-channel-btn ${amIStreaming ? 'icon-box-btn-active' : ''}`}
                        onClick={handleToggleStream}
                    >
                        {amIStreaming ? 'stop streaming' : 'start streaming'}
                    </button>
                </div>
                {localStream && (
                    <div className="suite-box">
                        <div className="suite-section-title">Currently streaming:</div>
                        <div className="suite-stream-label-text" title={streamLabel}>
                            {streamLabel}
                        </div>
                        <div className="suite-fps-group">
                            {[15, 30, 60].map((val) => (
                                <button
                                    key={val}
                                    type="button"
                                    className={`switch-mode-btn suite-fps-btn ${fps === val ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => changeFps(val)}
                                >
                                    {val}fps
                                </button>
                            ))}
                        </div>
                        <button
                            type="button"
                            className="switch-mode-btn suite-channel-btn"
                            onClick={changeStreamSource}
                        >
                            change stream
                        </button>

                        <button
                            type="button"
                            className={`switch-mode-btn suite-channel-btn ${streamLowPower ? 'icon-box-btn-active' : ''}`}
                            onClick={toggleStreamLowPower}
                        >
                            {streamLowPower ? 'low power: on' : 'low power mode'}
                        </button>
                        <button
                            type="button"
                            className={`switch-mode-btn suite-channel-btn ${hidePreview ? 'icon-box-btn-active' : ''}`}
                            onClick={() => setHidePreview((prev) => !prev)}
                        >
                            {hidePreview ? 'show preview' : 'hide preview'}
                        </button>
                    </div>
                )}

                {(remoteStream || remoteStreamer) && (
                    <div className="suite-box">
                        <div className="suite-section-title">Currently watching:</div>
                        <div className="suite-stream-label-text" title={remoteStreamer?.streamLabel || remoteStreamer?.username}>
                            {remoteStreamer?.streamLabel || remoteStreamer?.username || 'stream'}
                        </div>
                        <label className="suite-vol-control">
                            <span>vol {Math.round(mediaVolume * 100)}%</span>
                            <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.05"
                                value={mediaVolume}
                                onChange={(e) => setMediaVolume(Number(e.target.value))}
                            />
                        </label>
                    </div>
                )}
                {liveState.mode === 'neko' && (
                    <div className="suite-box">
                        <div className="suite-section-title">Neko audio:</div>
                        <label className="suite-vol-control">
                            <span>vol {Math.round(mediaVolume * 100)}%</span>
                            <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.05"
                                value={mediaVolume}
                                onChange={(e) => setMediaVolume(Number(e.target.value))}
                            />
                        </label>
                    </div>
                )}
                {/* Bottom Hardware */}
                <div className="suite-dock-card">
                    <div className="suite-dock">
                        <button
                            type="button"
                            className={`switch-mode-btn suite-dock-btn ${micOn ? 'icon-box-btn-active' : ''}`}
                            onClick={toggleMic}
                        >
                            <MicIcon />
                            <span>{micOn ? 'mic on' : 'mic off'}</span>
                        </button>
                        <button
                            type="button"
                            className={`switch-mode-btn suite-dock-btn ${deafened ? 'toast-error' : ''}`}
                            onClick={toggleDeafen}
                        >
                            <HeadphonesIcon />
                            <span>{deafened ? 'deafened' : 'audio'}</span>
                        </button>
                        <button
                            type="button"
                            className={`switch-mode-btn suite-dock-btn ${isHoldingNeko ? 'icon-box-btn-active' : ''}`}
                            disabled={liveState.mode !== 'neko'}
                            onClick={handleTakeControl}
                            title={liveState.mode !== 'neko' ? 'Only available during Neko browser mode' : 'Take control'}
                        >
                            <MouseIcon />
                            <span>{isHoldingNeko ? 'holding' : 'req ctrl'}</span>
                        </button>
                    </div>
                </div>
            </aside>
            {/* CENTER COLUMN */}
            <main className="suite-center-col">
                <div className="suite-stage-topbar">
                    <div className="suite-stage-titles">
                        <button
                            type="button"
                            className="icon-box-btn suite-mobile-btn"
                            onClick={() => setMobileDrawer((d) => (d === 'left' ? null : 'left'))}
                            title="Room Controls & Roster"
                        >
                            <MenuIcon />
                        </button>
                        <span className="role-pill">
                            {streamStats?.width
                                ? `${streamStats.width >= 1800 ? '1080p' : streamStats.width >= 1200 ? '720p' : `${streamStats.height}p`} ${streamStats.fps}fps web`
                                : liveState.mode === 'neko'
                                    ? '1080 60 neko'
                                    : '1080 60 web'}
                        </span>
                    </div>
                    <div className="suite-stage-titles">
                        <button
                            type="button"
                            className="icon-box-btn"
                            onClick={onLeaveRoom}
                            title="Click to go home"
                        >
                            <TvIcon />
                        </button>
                        <button
                            type="button"
                            className="icon-box-btn suite-mobile-btn"
                            onClick={() => setMobileDrawer((d) => (d === 'right' ? null : 'right'))}
                            title="Room Messages"
                        >
                            <ChatIcon />
                        </button>
                    </div>
                </div>
                {/* Main Browser / Stream Viewport */}
                <div
                    ref={viewportRef}
                    className={`suite-viewport ${liveState.mode !== 'idle' ? 'stage-active' : ''}`}
                >
                    <button
                        type="button"
                        className="role-pill clickable suite-fullscreen-btn"
                        onClick={toggleFullscreen}
                        title="Toggle Fullscreen"
                    >
                        <MaximizeIcon />
                    </button>
                    {liveState.mode === 'idle' && (
                        <div className="suite-standby">
                            <div className="hub-badge">no activity</div>
                            <p className="server-telemetry">
                                start neko or start streaming from the left panel
                            </p>
                        </div>
                    )}

                    {liveState.mode === 'neko' && (
                        <div className="neko-os-window">
                            <div className="neko-os-titlebar">
                                <span>
                                    neko-browser.exe — [controller: <b>{controllerUser?.username || 'none'}</b>]
                                </span>
                                <span className="server-telemetry">
                                    {lowPowerMode ? 'LOW POWER' : 'SYNCED'}
                                </span>
                            </div>
                            <div className="neko-os-urlbar">
                                <input
                                    type="text"
                                    className="retro-input neko-url-input"
                                    value={virtualUrl}
                                    onChange={(e) => setVirtualUrl(e.target.value)}
                                />
                            </div>
                            <div className="neko-os-canvas" onMouseMove={handleViewportMouseMove}>
                                <div className="suite-standby">
                                    <div className="hub-badge">virtual browser viewport</div>
                                    <p className="server-telemetry">{virtualUrl}</p>
                                </div>
                                {/* Live Shared Remote */}
                                {controllerUser && (
                                    <div
                                        className="neko-remote-cursor"
                                        style={{
                                            left: `${remoteCursor.x}%`,
                                            top: `${remoteCursor.y}%`,
                                        }}
                                    >
                                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                                            <path
                                                d="M4 3L11.5 20L14.5 13.5L21 10.5L4 3Z"
                                                fill="var(--accent-lavender)"
                                                stroke="#0a0b12"
                                                strokeWidth="2"
                                            />
                                        </svg>
                                        <span className="neko-cursor-tag">
                                            {remoteCursor.username || controllerUser.username}
                                        </span>
                                    </div>
                                )}
                            </div>


                        </div>
                    )}

                    {liveState.mode === 'stream' && (
                        <div className="suite-stream-stage">
                            {remoteStream && (!localStream || !swapStreams) ? (
                                <StreamVideo
                                    stream={remoteStream}
                                    muted={deafened}
                                    className="suite-stream-video"
                                    volume={mediaVolume}
                                />
                            ) : localStream ? (
                                hidePreview ? (
                                    <div className="suite-standby">
                                        <div className="hub-badge">saving power</div>
                                        <p className="server-telemetry">
                                            preview hidden — streaming {streamLabel}
                                        </p>
                                    </div>
                                ) : (
                                    <StreamVideo
                                        stream={localStream}
                                        muted
                                        className="suite-stream-video"
                                        volume={mediaVolume}
                                    />
                                )
                            ) : (
                                <div className="suite-standby">
                                    <div className="hub-badge">connecting stream...</div>
                                    <p className="server-telemetry">
                                        {liveState.activeUsers
                                            .filter((u) => u.streaming)
                                            .map((u) => u.username)
                                            .join(' & ') || 'waiting for video track'}
                                    </p>
                                </div>
                            )}
                            {/* Bottom-Right */}
                            {localStream && (

                                <div className="suite-pip-tray">
                                    <button
                                        type="button"
                                        className="role-pill clickable suite-pip-eye"
                                        onClick={() => setShowSelfPip((prev) => !prev)}
                                        title="Toggle your stream preview"
                                    >
                                        {showSelfPip ? '👁 hide' : '👁 show'}
                                    </button>
                                    {showSelfPip && (
                                        <div
                                            className={`suite-pip-box ${remoteStream ? 'clickable' : ''}`}
                                            onClick={() => remoteStream && setSwapStreams((s) => !s)}
                                            title={remoteStream ? 'Click to swap main stage & PiP' : 'Your active stream'}
                                        >
                                            <StreamVideo
                                                stream={swapStreams && remoteStream ? remoteStream : localStream}
                                                muted={!(swapStreams && remoteStream) || deafened}
                                                className="suite-pip-video"
                                                volume={mediaVolume}
                                            />
                                            <span className="suite-pip-label">
                                                {swapStreams && remoteStream ? 'their stream' : 'your stream'}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>
                {/* Conditional Browser Controls */}
                {liveState.mode === 'neko' && (
                    <div className="suite-browser-controls">
                        <button type="button" className="switch-mode-btn" onClick={handleTakeControl}>
                            {liveState.controllerId === user.id ? 'holding control' : 'take control'}
                        </button>
                        <button
                            type="button"
                            className="switch-mode-btn"
                            onClick={() => setLowPowerMode((p) => !p)}
                        >
                            {lowPowerMode ? 'low power: on' : 'low power mode'}
                        </button>
                    </div>
                )}
                {/* Bottom 2 PFP */}
                <div className="suite-pfp-row">
                    {memberSlots.map((member, idx) => {
                        const activeMember = member && liveState.activeUsers.find((u) => u.id === member.id);
                        const isPresent = Boolean(activeMember);
                        const memberStatus = !member
                            ? 'offline'
                            : member.id === user.id
                                ? myStatus
                                : activeMember?.status || (isPresent ? 'online' : 'offline');
                        const isBreathing = isPresent && (memberStatus === 'away' || liveState.mode === 'idle');
                        return (
                            <button
                                key={member ? member.id : `empty-${idx}`}
                                type="button"
                                disabled={!member}
                                className={`avatar-circle suite-stage-pfp ${isPresent ? `ring ring-${memberStatus}` : 'suite-pfp-offline'
                                    } ${isBreathing ? 'pfp-breathing' : ''}`}
                                onClick={() => member && onOpenProfile(member)}
                                title={member ? `@${member.username} (${memberStatus})` : 'Invite a friend to fill slot 2'}
                            >
                                {member ? (
                                    member.avatarUrl ? (
                                        <img src={member.avatarUrl} alt="" className="avatar-img" />
                                    ) : (
                                        member.username.slice(0, 2).toUpperCase()
                                    )
                                ) : (
                                    '?'
                                )}
                            </button>
                        );
                    })}
                </div>
            </main>
            {/* RIGHT COLUMN */}
            <aside className={`suite-right-col ${mobileDrawer === 'right' ? 'drawer-open' : ''}`}>
                <div className="suite-chat-header">
                    <span className="hub-badge">messages</span>
                    <button
                        type="button"
                        className="icon-box-btn suite-mobile-btn suite-close-btn"
                        onClick={() => setMobileDrawer(null)}
                        title="Close Messages"
                    >
                        ×
                    </button>
                </div>
                <div className="suite-chat-feed" ref={chatFeedRef}>
                    {messages.map((msg, idx) => {
                        const dateLabel = formatDateLabel(msg.createdAt);
                        const prevLabel = idx > 0 ? formatDateLabel(messages[idx - 1].createdAt) : null;
                        const showDivider = dateLabel !== prevLabel;
                        const isMine = msg.senderId === user.id;
                        const isGhost = Boolean(msg.deletedAt);
                        const isStickerOnly = Boolean(msg.stickerUrl && !msg.content);
                        return (
                            <div key={msg.id}>
                                {showDivider && (
                                    <div className="suite-date-divider">
                                        <span>{dateLabel}</span>
                                    </div>
                                )}
                                <div className={`suite-msg-group ${isMine ? 'suite-msg-mine' : 'suite-msg-theirs'}`}>
                                    <div className="suite-msg-meta">
                                        {isMine ? (
                                            <>
                                                <span>{formatTime(msg.createdAt)}</span>
                                                <b>{msg.username}</b>
                                            </>
                                        ) : (
                                            <>
                                                <b>{msg.username}</b>
                                                <span>{formatTime(msg.createdAt)}</span>
                                            </>
                                        )}
                                    </div>
                                    {isGhost ? (
                                        <div className="suite-msg-ghost">
                                            <span>something was here</span>
                                            <GhostIcon />
                                        </div>
                                    ) : (
                                        <div
                                            className={`${isStickerOnly ? 'suite-msg-bubble-sticker' : 'suite-msg-bubble'} suite-msg-wrap`}
                                        >
                                            {isMine && deleteMode && (
                                                <button
                                                    type="button"
                                                    className="sticker-del-btn suite-msg-del-btn"
                                                    onClick={() => handleDeleteMessage(msg.id)}
                                                    title="Delete message"
                                                >
                                                    ×
                                                </button>
                                            )}
                                            {msg.stickerUrl && (
                                                <img src={msg.stickerUrl} alt="sticker" className="suite-msg-sticker" />
                                            )}
                                            {msg.content && <div>{msg.content}</div>}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
                {/* Chat Input Bar */}
                <div className="suite-chat-footer">
                    {showStickerTray && (
                        <div className="sticker-popover">
                            <div className="sticker-header">
                                <span>stickers ({stickers.length}/10)</span>
                                {stickers.length < 10 && (
                                    <label className="role-pill clickable">
                                        + add
                                        <input type="file" accept="image/*" onChange={handleStickerUpload} hidden />
                                    </label>
                                )}
                            </div>
                            <div className="sticker-grid">
                                {stickers.map((st) => (
                                    <div
                                        key={st.id}
                                        className="sticker-item"
                                        onClick={() => handleSendSticker(st.fileUrl)}
                                    >
                                        <img src={st.fileUrl} alt="" className="sticker-thumb" />
                                        <button
                                            type="button"
                                            className="sticker-del-btn"
                                            onClick={(e) => handleStickerDelete(st.id, e)}
                                            title="Delete sticker"
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    <form className="suite-chat-form" onSubmit={handleSendChat}>
                        <div className="suite-chat-tools">
                            <button
                                type="button"
                                className={`icon-box-btn suite-tool-btn ${showStickerTray ? 'icon-box-btn-active' : ''}`}
                                onClick={() => setShowStickerTray((prev) => !prev)}
                                title="Custom Stickers (max 10)"
                            >
                                +
                            </button>
                            <button
                                type="button"
                                className={`icon-box-btn suite-tool-btn ${deleteMode ? 'toast-error' : ''}`}
                                onClick={() => setDeleteMode((prev) => !prev)}
                                title="Toggle Delete Messages"
                            >
                                <TrashIcon />
                            </button>
                        </div>
                        <input
                            type="text"
                            className="retro-input suite-chat-input"
                            placeholder="type a message..."
                            value={chatText}
                            onChange={(e) => setChatText(e.target.value)}
                        />
                        <button type="submit" className="icon-box-btn" title="Send">
                            <SendIcon />
                        </button>
                    </form>
                </div>
            </aside>
            {/* Delete Room Confirmation Modal */}
            {showDeleteConfirm && (
                <div className="modal-backdrop" onClick={() => setShowDeleteConfirm(false)}>
                    <div className="notif-popover" onClick={(e) => e.stopPropagation()}>
                        <div className="notif-header">
                            <span className="hub-badge">[confirm_delete]</span>
                        </div>
                        <p className="notif-empty">
                            Are you sure you want to delete <b>{room.name}</b>? All messages in this room will be removed.
                        </p>
                        <div className="modal-footer">
                            <button
                                type="button"
                                className="switch-mode-btn"
                                onClick={() => setShowDeleteConfirm(false)}
                            >
                                cancel
                            </button>
                            <button
                                type="button"
                                className="switch-mode-btn suite-delete-btn"
                                onClick={handleConfirmDeleteRoom}
                            >
                                confirm delete
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}