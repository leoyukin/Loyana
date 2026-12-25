import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    inviteToRoom,
    deleteRoom,
    getRoomMessages,
    getStickers,
    uploadSticker,
    deleteSticker,
    uploadRoomBackground,
    resetRoomBackground,
    uploadChatImage,
    resetRoomStreamKey,
    updateRoomDetails,
    transferRoomOwnership,
} from '../api/rooms.js';
import { updateThought } from '../api/profile.js';
import useWhipStream from '../hooks/useWhipStream.js';
import LoadingDots from './LoadingDots.jsx';
import Ps2Orbs from './Ps2Orbs.jsx';
import MusicCapsule from './MusicCapsule.jsx';
import YouTubeStage from './YouTubeStage.jsx';
import TiltCard from './TiltCard.jsx';
import { playSfx } from '../utils/sfx.js';
import useVoiceChat from '../hooks/useVoiceChat.js';
import useScreenShare from "../hooks/useScreenShare.js";
import { TvIcon, MicIcon, HeadphonesIcon, SendIcon, MouseIcon, MenuIcon, ChatIcon, MaximizeIcon, TrashIcon, GhostIcon, ImageIcon, StickerIcon, SettingsIcon, RepeatIcon, StreakFlameIcon } from './Icons.jsx';

const DEFAULT_QUICK_REACTIONS = ['❤️', '😂', '🔥', '👍', '👀', '✨'];
const ALL_REACTION_EMOJIS = [
    '❤️', '😂', '🔥', '👍', '👀', '✨',
    '😭', '🥹', '😍', '🥰', '😘', '😊',
    '😁', '🤣', '😅', '😉', '😎', '🤩',
    '🤔', '😮', '😱', '😳', '🥺', '😢',
    '😤', '😡', '🤯', '😴', '🫠', '🫡',
    '💀', '👻', '🤡', '😈', '🫶', '🙏',
    '👏', '🙌', '🤝', '✌️', '👌', '👎',
    '💯', '⚡', '💥', '🌟', '🌙', '☁️',
    '💔', '🖤', '🤍', '💜', '💙', '🩷',
    '🎉', '🎶', '🎮', '☕', '🍕', '🐱',
];

function loadRecentReactions() {
    try {
        const raw = localStorage.getItem('loyana_recent_reactions');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.slice(0, 6);
        }
    } catch {
        // fallback to defaults
    }
    return DEFAULT_QUICK_REACTIONS;
}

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
    const mutedRef = useRef(muted);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return undefined;
        video.srcObject = stream || null;
        if (!stream) return undefined;

        const tryPlay = () => {
            video.muted = mutedRef.current;
            video.play().catch(() => {
                video.muted = true;
                video.play().catch(() => { });
                if (!mutedRef.current) {
                    const unmuteOnClick = () => {
                        if (videoRef.current) videoRef.current.muted = mutedRef.current;
                    };
                    window.addEventListener('pointerdown', unmuteOnClick, { once: true });
                }
            });
        };

        tryPlay();
        video.addEventListener('canplay', tryPlay);
        const tracks = stream.getTracks();
        tracks.forEach((t) => t.addEventListener('unmute', tryPlay));

        return () => {
            video.removeEventListener('canplay', tryPlay);
            tracks.forEach((t) => t.removeEventListener('unmute', tryPlay));
        };
    }, [stream]);

    useEffect(() => {
        mutedRef.current = muted;
        if (videoRef.current) {
            videoRef.current.muted = muted;
        }
    }, [muted]);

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
    onRoomUpdated,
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
    const amIObsStreamer = liveState.mode === 'obs' && liveState.obsStreamer?.userId === user.id;
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [hidePreview, setHidePreview] = useState(false);
    const [nekoPassword, setNekoPassword] = useState(null);
    const [roomBgUrl, setRoomBgUrl] = useState(room.bgUrl || null);
    const [roomBgBlur, setRoomBgBlur] = useState(() => (typeof room.bgBlur === 'number' ? room.bgBlur : 10));
    const blurSaveTimerRef = useRef(null);
    const [lightboxImage, setLightboxImage] = useState(null);
    const [myStreamKey, setMyStreamKey] = useState(room.streamKey || '');
    const [showRoomSettings, setShowRoomSettings] = useState(false);
    const [showAudioSettings, setShowAudioSettings] = useState(false);
    const [streamingMinimized, setStreamingMinimized] = useState(true);
    const [currentStreamMinimized, setCurrentStreamMinimized] = useState(false);
    const [showStreamKeyModal, setShowStreamKeyModal] = useState(false);
    const [watchState, setWatchState] = useState(null);
    const [showWatchInput, setShowWatchInput] = useState(false);
    const [watchUrlDraft, setWatchUrlDraft] = useState('');
    const [jukeboxPlaying, setJukeboxPlaying] = useState(false);
    const [revealKey, setRevealKey] = useState(false);
    const [thoughtsByUser, setThoughtsByUser] = useState(() => {
        const init = {};
        for (const m of room.members || []) {
            if (m?.thoughtText) init[m.id] = m.thoughtText;
        }
        return init;
    });
    const [editingThought, setEditingThought] = useState(false);
    const [thoughtDraft, setThoughtDraft] = useState('');
    const [savingThought, setSavingThought] = useState(false);
    const [editRoomName, setEditRoomName] = useState(room.name || '');
    const [editAvatarFile, setEditAvatarFile] = useState(null);
    const [editBannerFile, setEditBannerFile] = useState(null);
    const [savingRoomEdit, setSavingRoomEdit] = useState(false);
    const [transferringOwner, setTransferringOwner] = useState(false);
    const [reactPicker, setReactPicker] = useState(null);
    const [expandEmojiGrid, setExpandEmojiGrid] = useState(false);
    const [recentReactions, setRecentReactions] = useState(loadRecentReactions);
    const [typingUsers, setTypingUsers] = useState([]);
    const [lastTypingText, setLastTypingText] = useState('');
    const [fsOverlayMsgs, setFsOverlayMsgs] = useState([]);
    const chatFeedRef = useRef(null);
    const typingTimeoutRef = useRef(null);
    const isTypingRef = useRef(false);
    const isFsActiveRef = useRef(false);
    const overlayTimersRef = useRef([]);
    const onRoomUpdatedRef = useRef(onRoomUpdated);
    useEffect(() => {
        onRoomUpdatedRef.current = onRoomUpdated;
    }, [onRoomUpdated]);
    const isOwner = room.ownerId === user.id;
    const canUseNeko = user.role === 'admin' || user.role === 'trusted';
    const whipUrl = `${window.location.origin}/whip/room_${room.id}/whip`;
    const {
        micOn,
        deafened,
        toggleMic,
        toggleDeafen,
        connection,
        speaking,
        pingMs,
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
    } = useVoiceChat({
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
    const { obsStream, obsStats, reconnectObs } = useWhipStream({ roomId: room.id, active: liveState.mode === 'obs' })
    const [swapStreams, setSwapStreams] = useState(false);
    const [mediaVolume, setMediaVolumeState] = useState(() => {
        const raw = localStorage.getItem('loyana_stream_vol');
        if (raw === null || raw === '') return 0.8;
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : 0.8;
    });

    function updateMediaVolume(val) {
        const clamped = Math.min(1, Math.max(0, Number(Number(val).toFixed(2))));
        setMediaVolumeState(clamped);
        localStorage.setItem('loyana_stream_vol', String(clamped));
    }
    const viewportRef = useRef(null);
    const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
    const [nativeFullscreen, setNativeFullscreen] = useState(false);
    const isFullscreen = nativeFullscreen || pseudoFullscreen;
    useEffect(() => {
        isFsActiveRef.current = isFullscreen;
    }, [isFullscreen]);

    useEffect(() => {
        function syncFullscreen() {
            const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
            setNativeFullscreen(active);
        }
        function onKeyDown(e) {
            if (e.key === 'Escape') {
                setPseudoFullscreen(false);
            }
        }
        document.addEventListener('fullscreenchange', syncFullscreen);
        document.addEventListener('webkitfullscreenchange', syncFullscreen);
        window.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('fullscreenchange', syncFullscreen);
            document.removeEventListener('webkitfullscreenchange', syncFullscreen);
            window.removeEventListener('keydown', onKeyDown);
        };
    }, []);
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
            let prevLiveMode = null;
            function joinRoomChannel() {
                socket.emit('room:join', { roomId: room.id });
            }
            joinRoomChannel();
            socket.on('connect', joinRoomChannel);
            function handleRoomState(state) {
                if (Number(state.roomId) === Number(room.id)) {
                    if (prevLiveMode === 'idle' && state.mode && state.mode !== 'idle') {
                        playSfx('activity');
                    }
                    prevLiveMode = state.mode || 'idle';
                    setLiveState(state);
                    if (state.mode !== 'neko') setNekoPassword(null);
                }
            }
            function handleChatMessage(msg) {
                if (Number(msg.roomId) === Number(room.id)) {
                    setMessages((prev) => [...prev, msg]);
                    if (Number(msg.userId) !== Number(user.id)) {
                        playSfx('receive');
                    }
                    if (isFsActiveRef.current) {
                        const toastId = `${msg.id}-${Date.now()}`;
                        const preview = msg.content
                            ? msg.content
                            : msg.stickerUrl
                                ? '[sticker]'
                                : '[image]';
                        setFsOverlayMsgs((prev) => [
                            ...prev.slice(-3),
                            { id: toastId, username: msg.username, text: preview },
                        ]);
                        const t = setTimeout(() => {
                            setFsOverlayMsgs((prev) => prev.filter((item) => item.id !== toastId));
                        }, 6000);
                        overlayTimersRef.current.push(t);
                    }
                }
            }
            function handleChatReactions({ messageId, reactions }) {
                setMessages((prev) =>
                    prev.map((m) => (m.id === messageId ? { ...m, reactions: reactions || [] } : m))
                );
            }
            function handleChatTyping({ roomId: targetRoomId, userId: typerId, username, typing }) {
                if (Number(targetRoomId) !== Number(room.id) || Number(typerId) === Number(user.id)) return;
                setTypingUsers((prev) => {
                    const filtered = prev.filter((u) => u.userId !== typerId);
                    const next = typing ? [...filtered, { userId: typerId, username }] : filtered;
                    if (next.length > 0) {
                        setLastTypingText(`@${next.map((u) => u.username).join(', ')} is typing`);
                    }
                    return next;
                });
            }
            function handleRoomNotice(payload) {
                if (payload?.message) {
                    showToast(payload.message, 'success');
                    playSfx('notify');
                }
            }
            function handleRoomError(payload) {
                if (payload?.error) showToast(payload.error, 'error');
            }
            function handleNekoReady(payload) {
                if (Number(payload.roomId) === Number(room.id) && payload.password) {
                    setNekoPassword(payload.password);
                }
            }
            function handleMessageDeleted({ id, deletedAt }) {
                setMessages((prev) =>
                    prev.map((m) =>
                        m.id === id
                            ? { ...m, content: null, stickerUrl: null, imageUrl: null, deletedAt }
                            : m
                    )
                );
            }
            function handleRoomBgUpdated(payload) {
                if (Number(payload?.roomId) === Number(room.id)) {
                    setRoomBgUrl(payload.bgUrl || null);
                }
            }
            function handleProfileThought(payload) {
                if (!payload?.userId) return;
                setThoughtsByUser((prev) => ({
                    ...prev,
                    [payload.userId]: payload.thoughtText || null,
                }));
            }
            function handleRoomUpdated(payload) {
                if (Number(payload?.id) === Number(room.id)) {
                    onRoomUpdatedRef.current?.(payload);
                    if (payload.name) setEditRoomName(payload.name);
                    if (typeof payload.bgBlur === 'number') setRoomBgBlur(payload.bgBlur);
                }
            }
            function handleYtState(payload) {
                if (Number(payload?.roomId) === Number(room.id)) {
                    setWatchState({ ...payload, receivedAt: Date.now() });
                }
            }
            socket.on('room:state', handleRoomState);
            socket.on('chat:message', handleChatMessage);
            socket.on('room:notice', handleRoomNotice);
            socket.on('neko:ready', handleNekoReady);
            socket.on('room:error', handleRoomError);
            socket.on('chat:message_deleted', handleMessageDeleted);
            socket.on('room:bg_updated', handleRoomBgUpdated);
            socket.on('profile:thought', handleProfileThought);
            socket.on('room:updated', handleRoomUpdated);
            socket.on('chat:reactions', handleChatReactions);
            socket.on('chat:typing', handleChatTyping);
            socket.on('yt:state', handleYtState);
            return () => {
                cancelled = true;
                socket.emit('room:leave');
                socket.off('connect', joinRoomChannel);
                socket.off('room:state', handleRoomState);
                socket.off('chat:message', handleChatMessage);
                socket.off('room:notice', handleRoomNotice);
                socket.off('neko:ready', handleNekoReady);
                socket.off('room:error', handleRoomError);
                socket.off('chat:message_deleted', handleMessageDeleted);
                socket.off('room:bg_updated', handleRoomBgUpdated);
                socket.off('profile:thought', handleProfileThought);
                socket.off('room:updated', handleRoomUpdated);
                socket.off('chat:reactions', handleChatReactions);
                socket.off('chat:typing', handleChatTyping);
                socket.off('yt:state', handleYtState);
                setTypingUsers([]);
                overlayTimersRef.current.forEach((t) => clearTimeout(t));
                overlayTimersRef.current = [];
            };
        }
        return () => {
            cancelled = true;
        };
    }, [room.id, socket, showToast, user.id]);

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
        if (liveState.mode === 'neko' || liveState.mode === 'obs') {
            showToast('Stop Neko or active broadcast before starting screen share', 'error');
            return;
        }
        toggleScreenShare();
    }
    function handleTakeControl() {
        if (!socket) return;
        socket.emit('room:take_control', { roomId: room.id });
    }
    function handleWatchEnqueue(e) {
        e.preventDefault();
        const trimmed = watchUrlDraft.trim();
        if (!trimmed || !socket) return;
        socket.emit('yt:enqueue', { roomId: room.id, url: trimmed });
        setWatchUrlDraft('');
        setShowWatchInput(false);
    }
    function emitRoomTyping(nextTyping) {
        if (!socket) return;
        if (isTypingRef.current !== nextTyping) {
            isTypingRef.current = nextTyping;
            socket.emit('chat:typing', { roomId: room.id, typing: nextTyping });
        }
    }

    function handleRoomInputChange(val) {
        setChatText(val);
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        if (val.trim()) {
            emitRoomTyping(true);
            typingTimeoutRef.current = setTimeout(() => emitRoomTyping(false), 2200);
        } else {
            emitRoomTyping(false);
        }
    }

    useEffect(() => {
        if (!reactPicker) return undefined;
        function handleDocClick(e) {
            if (!e.target.closest('.msg-react-popover') && !e.target.closest('.msg-react-trigger')) {
                setReactPicker(null);
                setExpandEmojiGrid(false);
            }
        }
        function handleDismiss() {
            setReactPicker(null);
            setExpandEmojiGrid(false);
        }
        const feedEl = chatFeedRef.current;
        document.addEventListener('pointerdown', handleDocClick);
        window.addEventListener('resize', handleDismiss);
        if (feedEl) feedEl.addEventListener('scroll', handleDismiss, { passive: true });
        return () => {
            document.removeEventListener('pointerdown', handleDocClick);
            window.removeEventListener('resize', handleDismiss);
            if (feedEl) feedEl.removeEventListener('scroll', handleDismiss);
        };
    }, [reactPicker]);

    function handleToggleReaction(messageId, emoji) {
        if (!socket) return;
        playSfx('react');
        socket.emit('chat:react', { messageId, emoji });
        setRecentReactions((prev) => {
            const next = [emoji, ...prev.filter((em) => em !== emoji)].slice(0, 6);
            try {
                localStorage.setItem('loyana_recent_reactions', JSON.stringify(next));
            } catch {
                // ignore storage quota errors
            }
            return next;
        });
        setReactPicker(null);
        setExpandEmojiGrid(false);
    }

    function handleSendChat(e) {
        e.preventDefault();
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        emitRoomTyping(false);
        const text = chatText.trim();
        if (!text || !socket) return;
        playSfx('send');
        socket.emit('chat:send', { roomId: room.id, content: text });
        setChatText('');
    }
    function handleSendSticker(fileUrl) {
        if (!socket) return;
        playSfx('send');
        socket.emit('chat:send', { roomId: room.id, stickerUrl: fileUrl });
        setShowStickerTray(false);
    }

    function handleDeleteMessage(messageId) {
        if (!socket) return;
        socket.emit('chat:delete', { messageId });
    }

    async function handleSaveThought(nextText) {
        setSavingThought(true);
        try {
            const data = await updateThought(nextText);
            setThoughtsByUser((prev) => ({ ...prev, [user.id]: data.thoughtText || null }));
            setEditingThought(false);
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setSavingThought(false);
        }
    }

    async function handleSaveRoomDetails(e) {
        e.preventDefault();
        setSavingRoomEdit(true);
        try {
            const formData = new FormData();
            if (editRoomName.trim() && editRoomName.trim() !== room.name) {
                formData.append('name', editRoomName.trim());
            }
            if (editAvatarFile) formData.append('avatar', editAvatarFile);
            if (editBannerFile) formData.append('banner', editBannerFile);
            const data = await updateRoomDetails(room.id, formData);
            onRoomUpdated?.(data.room);
            setEditAvatarFile(null);
            setEditBannerFile(null);
            showToast('Room updated', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setSavingRoomEdit(false);
        }
    }

    async function handleTransferOwnership(targetMember) {
        if (!targetMember) return;
        setTransferringOwner(true);
        try {
            const data = await transferRoomOwnership(room.id, targetMember.id);
            onRoomUpdated?.({ id: room.id, ownerId: data.ownerId });
            showToast(`Transferred ownership to @${targetMember.username}`, 'success');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setTransferringOwner(false);
        }
    }

    async function toggleFullscreen() {
        if (pseudoFullscreen) {
            setPseudoFullscreen(false);
            return;
        }
        const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsEl) {
            const exit = document.exitFullscreen || document.webkitExitFullscreen;
            await Promise.resolve(exit?.call(document)).catch(() => { });
            return;
        }
        const el = viewportRef.current;
        if (!el) return;
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (typeof req === 'function') {
            try {
                const res = req.call(el);
                if (res && typeof res.then === 'function') {
                    await res;
                } else {
                    await new Promise((r) => setTimeout(r, 120));
                }
                if (document.fullscreenElement || document.webkitFullscreenElement) {
                    return;
                }
            } catch {
                // Fall back below for Safari / iOS browsers that reject div fullscreen
            }
        }
        // On iOS Safari, <video> elements support true native fullscreen (hides Safari's URL bar on rotate)
        const videoEl = el.querySelector('video');
        if (videoEl && typeof videoEl.webkitEnterFullscreen === 'function') {
            try {
                videoEl.webkitEnterFullscreen();
                return;
            } catch {
                // Fall back to CSS pseudo-fullscreen if iOS refuses native video fullscreen
            }
        }
        // Use CSS pseudo-fullscreen so the fullscreen chat overlay & controls stay visible on Safari/iOS.
        setPseudoFullscreen(true);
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
    async function handleBgUpload(e) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
            const data = await uploadRoomBackground(room.id, file);
            setRoomBgUrl(data.bgUrl);
            showToast('Room background updated', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }

    }

    useEffect(() => () => {
        if (blurSaveTimerRef.current) clearTimeout(blurSaveTimerRef.current);
    }, []);

    function handleRoomBlurChange(nextBlur) {
        const clamped = Math.min(24, Math.max(0, Math.round(Number(nextBlur) || 0)));
        setRoomBgBlur(clamped);
        if (blurSaveTimerRef.current) clearTimeout(blurSaveTimerRef.current);
        blurSaveTimerRef.current = setTimeout(async () => {
            try {
                const formData = new FormData();
                formData.append('bgBlur', String(clamped));
                const data = await updateRoomDetails(room.id, formData);
                onRoomUpdated?.(data.room);
            } catch (err) {
                showToast(err.message, 'error');
            }
        }, 250);
    }

    async function handleBgReset() {
        try {
            await resetRoomBackground(room.id);
            setRoomBgUrl(null);
            showToast('Restored default background', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }

    }

    async function handleResetStreamKey() {
        try {
            const data = await resetRoomStreamKey(room.id);
            setMyStreamKey(data.streamKey);
            showToast('Stream key rotated', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }

    }

    async function handleChatImageUploads(e) {
        const file = e.target.files?.[0];
        const caption = chatText.trim()
        e.target.value = '';
        if (!file) return;
        try {
            await uploadChatImage(room.id, file, caption);
            if (caption) setChatText('');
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
        <div
            className={`suite-layout ${roomBgUrl ? 'suite-with-wallpaper' : ''} ${liveState.mode !== 'idle' ? 'suite-media-live' : ''} ${pseudoFullscreen ? 'suite-pseudo-fullscreen' : ''}`}
            style={roomBgUrl ? {
                '--room-bg-image': `url("${roomBgUrl}")`,
                '--glass-blur': roomBgBlur > 0 ? `blur(${roomBgBlur}px) saturate(135%)` : 'none',
            } : undefined}
        >
            {mobileDrawer && (
                <div className="suite-drawer-backdrop" onClick={() => setMobileDrawer(null)} />
            )}
            {/* LEFT COLUMN */}
            <aside className={`suite-left-col ${mobileDrawer === 'left' ? 'drawer-open' : ''}`}>
                <div className="suite-col-header">
                    <div className="suite-brand">
                        ● loyana // <span className="main_hub">lounge</span>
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
                <div className="suite-left-body">
                    {/* Room Invite & Settings Modal Trigger */}
                    <div className="suite-box">
                        {isOwner && (
                            <>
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
                                <div className="suite-card-divider" />
                            </>
                        )}
                        <button
                            type="button"
                            className="switch-mode-btn suite-settings-trigger"
                            onClick={() => setShowRoomSettings(true)}
                        >
                            <SettingsIcon size={14} />
                            <span>room settings</span>
                        </button>
                    </div>
                    {/* Lounge Activity & Roster Showcase */}
                    <div className="suite-section">
                        <div className="suite-section-title">
                            Lounge Activity <span className="server-telemetry">· {liveState.activeUsers.length}/2 here</span>
                        </div>
                        <div className="suite-roster">
                            {liveState.activeUsers.map((u) => {
                                const uStatus = u.id === user.id ? myStatus : (u.status || 'online');
                                const isSpeaking = u.id === user.id ? speaking.local : speaking.remote;
                                return (
                                    <div key={u.id} className="suite-roster-card">
                                        <div className={`suite-roster-avatar ${isSpeaking ? 'speaking' : ''}`}>
                                            <img src={u.avatarUrl || '/default-avatar.svg'} alt="" className="avatar-img" />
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
                                        {liveState.mode === 'obs' && liveState.obsStreamer?.userId === u.id && (
                                            <span className="role-pill role-pill-online suite-ctrl-pill">LIVE</span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    {localStream && (
                        <div className="suite-box">
                            <div className="suite-collapse-header">
                                <span className="suite-collapse-title">Currently streaming</span>
                                <button
                                    type="button"
                                    className="macos-min-btn"
                                    onClick={() => setCurrentStreamMinimized((prev) => !prev)}
                                    title={currentStreamMinimized ? 'Expand stream controls' : 'Minimize stream controls'}
                                >
                                    {currentStreamMinimized ? '+' : '−'}
                                </button>
                            </div>
                            <div className="suite-stream-label-text" title={streamLabel}>
                                {streamLabel}
                            </div>
                            {!currentStreamMinimized && (
                                <>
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
                                </>
                            )}
                        </div>
                    )}
                    {amIObsStreamer && (
                        <div className="suite-box">
                            <div className="suite-section-title">External stream live:</div>
                            <div className="suite-stream-label-text">@{user.username} (WHIP)</div>
                            <button
                                type="button"
                                className={`switch-mode-btn suite-channel-btn ${hidePreview ? 'icon-box-btn-active' : ''}`}
                                onClick={() => setHidePreview((prev) => !prev)}
                            >
                                {hidePreview ? 'show preview' : 'hide preview'}
                            </button>
                        </div>
                    )}

                    {(remoteStream || remoteStreamer || (liveState.mode === 'obs' && !amIObsStreamer)) && (
                        <div className="suite-box">
                            <div className="suite-section-title">Currently watching:</div>
                            <div className="suite-stream-label-text" title={liveState.mode === 'obs' ? `${liveState.obsStreamer?.username || 'partner'} (live)` : (remoteStreamer?.streamLabel || remoteStreamer?.username)}>
                                {liveState.mode === 'obs' ? `${liveState.obsStreamer?.username || 'partner'} (live)` : (remoteStreamer?.streamLabel || remoteStreamer?.username || 'stream')}
                            </div>
                            <label className="suite-vol-control">
                                <span>vol {Math.round(mediaVolume * 100)}%</span>
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.05"
                                    value={mediaVolume}
                                    onChange={(e) => updateMediaVolume(Number(e.target.value))}
                                />
                            </label>
                        </div>
                    )}
                </div>
                <div className="suite-left-bottom">
                    {/* Collapsible Lounge Streaming Card */}
                    <div className="suite-box suite-launch-card">
                        <div className="suite-collapse-header">
                            <span className="suite-collapse-title">
                                Lounge Streaming
                                {(amIStreaming || liveState.mode === 'neko' || amIObsStreamer || liveState.mode === 'youtube') && (
                                    <span className="role-pill role-pill-online suite-ctrl-pill">LIVE</span>
                                )}
                            </span>
                            <button
                                type="button"
                                className="macos-min-btn"
                                onClick={() => setStreamingMinimized((prev) => !prev)}
                                title={streamingMinimized ? 'Expand Lounge Streaming' : 'Minimize Lounge Streaming'}
                            >
                                {streamingMinimized ? '+' : '−'}
                            </button>
                        </div>
                        {!streamingMinimized && (
                            <>
                                <button
                                    type="button"
                                    className={`switch-mode-btn suite-channel-btn ${amIStreaming ? 'icon-box-btn-active' : ''}`}
                                    onClick={handleToggleStream}
                                >
                                    {amIStreaming ? 'stop streaming' : 'start streaming'}
                                </button>
                                <button
                                    type="button"
                                    disabled={!canUseNeko}
                                    className={`switch-mode-btn suite-channel-btn ${liveState.mode === 'neko' ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => handleSetMode('neko')}
                                    title={canUseNeko ? 'Start or stop shared virtual browser' : 'Admin & Trusted only'}
                                >
                                    {liveState.mode === 'neko' ? 'stop neko' : 'start neko'}
                                </button>
                                {liveState.mode === 'neko' && (
                                    <button
                                        type="button"
                                        className={`switch-mode-btn suite-channel-btn ${isHoldingNeko ? 'icon-box-btn-active' : ''}`}
                                        onClick={handleTakeControl}
                                    >
                                        {isHoldingNeko ? 'holding browser ctrl' : 'take browser ctrl'}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className={`switch-mode-btn suite-channel-btn ${showStreamKeyModal || amIObsStreamer ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => setShowStreamKeyModal(true)}
                                >
                                    {amIObsStreamer ? 'stream key (live)' : 'stream key'}
                                </button>
                                <button
                                    type="button"
                                    disabled={jukeboxPlaying && liveState.mode !== 'youtube'}
                                    className={`switch-mode-btn suite-channel-btn ${liveState.mode === 'youtube' || (showWatchInput && !jukeboxPlaying) ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => setShowWatchInput((prev) => !prev)}
                                    title={jukeboxPlaying ? 'Pause Jukebox before starting Watch Together' : 'Watch YouTube together in sync'}
                                >
                                    {liveState.mode === 'youtube'
                                        ? 'watch together (live)'
                                        : jukeboxPlaying
                                            ? 'watch together (jukebox on)'
                                            : 'watch together'}
                                </button>
                                {showWatchInput && !jukeboxPlaying && (
                                    <form className="suite-yt-form" onSubmit={handleWatchEnqueue}>
                                        <input
                                            type="url"
                                            className="retro-input suite-invite-input"
                                            placeholder="paste youtube link..."
                                            value={watchUrlDraft}
                                            onChange={(e) => setWatchUrlDraft(e.target.value)}
                                        />
                                        <button type="submit" className="icon-box-btn suite-plus-btn" title="Add to Watch Together">
                                            +
                                        </button>
                                    </form>
                                )}
                            </>
                        )}
                    </div>
                    <MusicCapsule
                        roomId={room.id}
                        socket={socket}
                        deafened={deafened}
                        showToast={showToast}
                        disabled={liveState.mode === 'youtube'}
                        onPlayingChange={setJukeboxPlaying}
                    />
                    {/* Bottom Hardware + Live Latency Bar */}
                    <div className="suite-dock-card">
                        <div className="suite-dock-telemetry">
                            <span className={`suite-rtc-status rtc-${connection}`}>
                                ● {connection === 'connected' ? 'rtc connected' : connection === 'connecting' ? 'connecting...' : 'voice standby'}
                            </span>
                            <span
                                className={`suite-ms-pill ${pingMs !== null ? (pingMs <= 80 ? 'ms-good' : pingMs <= 160 ? 'ms-warn' : 'ms-bad') : ''}`}
                                title="WebRTC peer round-trip latency"
                            >
                                {pingMs !== null ? `${pingMs} ms` : '-- ms'}
                            </span>
                        </div>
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
                                className={`switch-mode-btn suite-dock-btn ${showAudioSettings ? 'icon-box-btn-active' : ''}`}
                                onClick={() => {
                                    refreshMicDevices();
                                    setShowAudioSettings(true);
                                }}
                                title="Mic & Audio Settings"
                            >
                                <SettingsIcon size={15} />
                                <span>settings</span>
                            </button>
                        </div>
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
                        <span className="hub-badge">
                            <span className="suite-room-hash">#</span>
                            {room.name}
                        </span>
                        <span className="role-pill">
                            {obsStats?.width
                                ? `${obsStats.width >= 1800 ? '1080p' : obsStats.width >= 1200 ? '720p' : `${obsStats.height}p`} ${obsStats.fps}fps live`
                                : streamStats?.width
                                    ? `${streamStats.width >= 1800 ? '1080p' : streamStats.width >= 1200 ? '720p' : `${streamStats.height}p`} ${streamStats.fps}fps web`
                                    : liveState.mode === 'obs'
                                        ? '1080p live'
                                        : liveState.mode === 'youtube'
                                            ? 'watch together'
                                            : liveState.mode === 'neko'
                                                ? '1080p 60 neko'
                                                : '1080p'}
                        </span>
                    </div>
                    <div className="suite-stage-titles">
                        <button
                            type="button"
                            className="icon-box-btn suite-home-btn"
                            onClick={onLeaveRoom}
                            title="Return to Main Hub"
                        >
                            <TvIcon size={16} />
                            <span>home</span>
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
                <div className="suite-stage-body">
                    {/* Main Browser / Stream Viewport */}
                    <div
                        ref={viewportRef}
                        className={`suite-viewport ${liveState.mode !== 'idle' ? 'stage-active' : ''} ${liveState.mode === 'youtube' ? 'stage-youtube' : ''} ${pseudoFullscreen ? 'suite-viewport-fullscreen' : ''}`}
                    >
                        <div className="suite-viewport-actions">
                            {liveState.mode === 'neko' && (
                                <button
                                    type="button"
                                    className={`role-pill clickable suite-neko-ctrl-pill ${isHoldingNeko ? 'role-pill-online' : ''}`}
                                    onClick={handleTakeControl}
                                    title="Take Neko browser keyboard & mouse control"
                                >
                                    <MouseIcon size={13} />
                                    <span>{isHoldingNeko ? 'holding ctrl' : 'take ctrl'}</span>
                                </button>
                            )}
                            {liveState.mode === 'obs' && !amIObsStreamer && (
                                <button
                                    type="button"
                                    className="role-pill clickable suite-neko-ctrl-pill"
                                    onClick={reconnectObs}
                                    title="Reconnect OBS video stream"
                                >
                                    <RepeatIcon size={13} />
                                    <span>sync</span>
                                </button>
                            )}
                            <button
                                type="button"
                                className={`role-pill clickable suite-fullscreen-btn ${isFullscreen ? 'icon-box-btn-active' : ''}`}
                                onClick={toggleFullscreen}
                                title={isFullscreen ? 'Exit Fullscreen' : 'Toggle Fullscreen'}
                                aria-pressed={isFullscreen}
                            >
                                <MaximizeIcon />
                            </button>
                        </div>
                        {liveState.mode === 'idle' && (
                            <div className="suite-standby">
                                <Ps2Orbs size={92} />
                                <div className="hub-badge">no activity</div>
                                <p className="server-telemetry">
                                    start watch together, neko, or streaming from the left panel
                                </p>
                            </div>
                        )}

                        {liveState.mode === 'youtube' && (
                            <YouTubeStage
                                roomId={room.id}
                                socket={socket}
                                user={user}
                                watchState={watchState}
                                volume={mediaVolume}
                                deafened={deafened}
                            />
                        )}

                        {liveState.mode === 'neko' && (
                            nekoPassword ? (
                                <iframe
                                    src={`/neko/?usr=${encodeURIComponent(user.username)}&pwd=${encodeURIComponent(nekoPassword)}&embed=1`}
                                    title="Neko Virtual Browser"
                                    className="neko-iframe"
                                    allow="autoplay; fullscreen; clipboard-read; clipboard-write"
                                    allowFullScreen
                                />
                            ) : (
                                <div className="suite-standby">
                                    <Ps2Orbs size={84} />
                                    <div className="hub-badge">
                                        starting neko <LoadingDots />
                                    </div>
                                    <p className="server-telemetry">
                                        booting virtual browser container...
                                    </p>
                                </div>
                            )
                        )}
                        {liveState.mode === 'obs' && (
                            <div className="suite-stream-stage">
                                {amIObsStreamer && hidePreview ? (
                                    <div className="suite-standby">
                                        <div className="hub-badge">saving power</div>
                                        <p className="server-telemetry">
                                            preview hidden — external broadcast live
                                        </p>
                                    </div>
                                ) : obsStream ? (
                                    <StreamVideo
                                        key={obsStream.id}
                                        stream={obsStream}
                                        muted={amIObsStreamer || deafened}
                                        className="suite-stream-video"
                                        volume={mediaVolume}
                                    />
                                ) : (
                                    <div className="suite-standby">
                                        <Ps2Orbs size={84} />
                                        <div className="hub-badge">
                                            connecting stream <LoadingDots />
                                        </div>
                                        <p className="server-telemetry">
                                            {liveState.obsStreamer?.username
                                                ? `@${liveState.obsStreamer.username} · negotiating whep stream`
                                                : 'negotiating whep stream'}
                                        </p>
                                    </div>
                                )}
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
                                {/* Bottom-Right PiP: Only appears when BOTH users are streaming */}
                                {localStream && remoteStream && (swapStreams || !hidePreview) && (
                                    <div className="suite-pip-tray">
                                        <div
                                            className="suite-pip-box clickable"
                                            onClick={() => setSwapStreams((s) => !s)}
                                            title="Click to swap main stage & PiP"
                                        >
                                            <StreamVideo
                                                stream={swapStreams ? remoteStream : localStream}
                                                muted={!swapStreams || deafened}
                                                className="suite-pip-video"
                                                volume={mediaVolume}
                                            />
                                            <span className="suite-pip-label">
                                                {swapStreams ? 'their stream' : 'your stream'}
                                            </span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                        {(isFullscreen || pseudoFullscreen) && fsOverlayMsgs.length > 0 && (
                            <div className="fs-chat-overlay" aria-live="polite">
                                {fsOverlayMsgs.map((item) => (
                                    <div key={item.id} className="fs-chat-toast">
                                        <b>@{item.username}</b> <span>{item.text}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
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
                            const isBreathing = isPresent && memberStatus === 'away';
                            const isMe = member && member.id === user.id;
                            const sideClass = idx === 0 ? 'thought-side-left' : 'thought-side-right';
                            const memberThought = member
                                ? (member.id in thoughtsByUser ? thoughtsByUser[member.id] : member.thoughtText)
                                : null;
                            return (
                                <div key={member ? member.id : `empty-${idx}`} className="stage-pfp-slot">
                                    {member && (memberThought || isMe) && (
                                        isMe ? (
                                            <button
                                                type="button"
                                                className={`thought-bubble ${sideClass} clickable ${!memberThought ? 'thought-bubble-empty' : ''}`}
                                                onClick={() => {
                                                    setThoughtDraft(memberThought || '');
                                                    setEditingThought((prev) => !prev);
                                                }}
                                                title={memberThought ? 'Click to edit your thought' : 'Add your thought'}
                                            >
                                                {memberThought ? (
                                                    <>
                                                        <svg className="thought-cloud-svg" viewBox="0 0 180 72" preserveAspectRatio="none" aria-hidden="true">
                                                            <path d="M38 56 H142 C158 56 170 46 170 34 C170 23 160 14 147 14 C143 6 132 2 120 4 C112 0 98 0 88 5 C77 0 62 2 55 11 C40 9 26 17 24 29 C14 31 10 38 12 46 C14 52 24 56 38 56 Z" />
                                                        </svg>
                                                        <span className="thought-bubble-text">{memberThought}</span>
                                                    </>
                                                ) : (
                                                    <span className="thought-plus">+</span>
                                                )}
                                            </button>
                                        ) : (
                                            <div
                                                className={`thought-bubble ${sideClass} ${!isPresent ? 'thought-bubble-offline' : ''}`}
                                                title={memberThought}
                                            >
                                                <svg className="thought-cloud-svg" viewBox="0 0 180 72" preserveAspectRatio="none" aria-hidden="true">
                                                    <path d="M38 56 H142 C158 56 170 46 170 34 C170 23 160 14 147 14 C143 6 132 2 120 4 C112 0 98 0 88 5 C77 0 62 2 55 11 C40 9 26 17 24 29 C14 31 10 38 12 46 C14 52 24 56 38 56 Z" />
                                                </svg>
                                                <span className="thought-bubble-text">{memberThought}</span>
                                            </div>
                                        )
                                    )}
                                    {isMe && editingThought && (
                                        <form
                                            className={`thought-editor-popover ${sideClass}`}
                                            onSubmit={(e) => {
                                                e.preventDefault();
                                                handleSaveThought(thoughtDraft);
                                            }}
                                        >
                                            <input
                                                type="text"
                                                className="retro-input thought-editor-input"
                                                maxLength={60}
                                                value={thoughtDraft}
                                                onChange={(e) => setThoughtDraft(e.target.value)}
                                                placeholder="your thought"
                                                autoFocus
                                            />
                                            <div className="thought-editor-actions">
                                                <span className="server-telemetry">{thoughtDraft.length}/60</span>
                                                <div className="notif-actions">
                                                    {memberThought && (
                                                        <button
                                                            type="button"
                                                            className="tui-mini-btn tui-danger"
                                                            disabled={savingThought}
                                                            onClick={() => handleSaveThought('')}
                                                        >
                                                            [clear]
                                                        </button>
                                                    )}
                                                    <button
                                                        type="submit"
                                                        className="tui-mini-btn"
                                                        disabled={savingThought}
                                                    >
                                                        {savingThought ? '...' : '[save]'}
                                                    </button>
                                                </div>
                                            </div>
                                        </form>
                                    )}
                                    <button
                                        type="button"
                                        disabled={!member}
                                        className={`avatar-circle suite-stage-pfp ${isPresent ? `ring ring-${memberStatus}` : 'suite-pfp-offline'
                                            } ${isBreathing ? 'pfp-breathing' : ''}`}
                                        onClick={() => member && onOpenProfile(member)}
                                        title={member ? `@${member.username} (${memberStatus})` : 'Invite a friend to fill slot 2'}
                                    >
                                        {member ? (
                                            <img src={member.avatarUrl || '/default-avatar.svg'} alt="" className="avatar-img" />
                                        ) : (
                                            '?'
                                        )}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </main>
            {/* RIGHT COLUMN */}
            <aside className={`suite-right-col ${mobileDrawer === 'right' ? 'drawer-open' : ''}`}>
                <div className="suite-col-header suite-chat-header">
                    <div className="suite-chat-header-left">
                        <span className="hub-badge suite-chat-title-badge">
                            <span>Messages</span>
                            {room.streakCount > 0 && (
                                <span className="streak-inline" title={`${room.streakCount}-day message streak`}>
                                    <span className="streak-sep">·</span>
                                    <StreakFlameIcon size={13} />
                                    <span>{room.streakCount}d</span>
                                </span>
                            )}
                        </span>
                    </div>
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
                    {messages.length === 0 ? (
                        <div className="dm-empty-hint">
                            no messages in {room.name} yet —
                        </div>
                    ) : (
                        messages.map((msg, idx) => {
                            const dateLabel = formatDateLabel(msg.createdAt);
                            const prevLabel = idx > 0 ? formatDateLabel(messages[idx - 1].createdAt) : null;
                            const showDivider = dateLabel !== prevLabel;
                            const isMine = msg.senderId === user.id;
                            const isGhost = Boolean(msg.deletedAt);
                            const isMediaOnly = Boolean((msg.stickerUrl || msg.imageUrl) && !msg.content);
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
                                                className={`${isMediaOnly ? 'suite-msg-bubble-media' : 'suite-msg-bubble'} suite-msg-wrap`}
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
                                                    <img
                                                        src={msg.stickerUrl}
                                                        alt="sticker"
                                                        loading="lazy"
                                                        decoding="async"
                                                        className="suite-msg-sticker"
                                                    />
                                                )}
                                                {msg.imageUrl && (
                                                    <img
                                                        src={msg.imageUrl}
                                                        alt="attachment"
                                                        loading="lazy"
                                                        decoding="async"
                                                        className="suite-msg-image clickable"
                                                        onClick={() => setLightboxImage(msg.imageUrl)}
                                                        title="Click to view full image"
                                                    />
                                                )}
                                                {msg.content && <div className="suite-msg-text">{msg.content}</div>}
                                            </div>
                                        )}
                                        {!isGhost && (
                                            <div className="msg-reaction-row">
                                                {Object.entries(
                                                    (msg.reactions || []).reduce((acc, r) => {
                                                        if (!acc[r.emoji]) acc[r.emoji] = [];
                                                        acc[r.emoji].push(r.userId);
                                                        return acc;
                                                    }, {})
                                                ).map(([emoji, userIds]) => {
                                                    const reactedByMe = userIds.includes(user.id);
                                                    return (
                                                        <button
                                                            key={emoji}
                                                            type="button"
                                                            className={`msg-reaction-pill ${reactedByMe ? 'msg-reaction-mine' : ''}`}
                                                            onClick={() => handleToggleReaction(msg.id, emoji)}
                                                        >
                                                            <span>{emoji}</span>
                                                            <span>{userIds.length}</span>
                                                        </button>
                                                    );
                                                })}
                                                <button
                                                    type="button"
                                                    className={`msg-react-trigger ${reactPicker?.msgId === msg.id ? 'msg-react-trigger-open' : ''}`}
                                                    onClick={(e) => {
                                                        const rect = e.currentTarget.getBoundingClientRect();
                                                        setReactPicker((prev) =>
                                                            prev?.msgId === msg.id
                                                                ? null
                                                                : {
                                                                      msgId: msg.id,
                                                                      isMine,
                                                                      rect: {
                                                                          top: rect.top,
                                                                          bottom: rect.bottom,
                                                                          left: rect.left,
                                                                          right: rect.right,
                                                                      },
                                                                  }
                                                        );
                                                        setExpandEmojiGrid(false);
                                                    }}
                                                    title="Add reaction"
                                                >
                                                    +
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
                {/* Chat Input Bar */}
                <div className="suite-chat-footer-wrap">
                    <div className="suite-chat-footer">
                        <div
                            className={`typing-indicator ${typingUsers.length > 0 ? 'typing-indicator-visible' : ''}`}
                            aria-live="polite"
                            aria-hidden={typingUsers.length === 0}
                        >
                            {typingUsers.length > 0
                                ? `@${typingUsers.map((u) => u.username).join(', ')} is typing`
                                : lastTypingText}
                            <span className="wave-dot">.</span>
                            <span className="wave-dot">.</span>
                            <span className="wave-dot">.</span>
                        </div>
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
                        <div className="suite-chat-toolbar">
                            <div className="suite-chat-tools-left">
                                <button
                                    type="button"
                                    className={`icon-box-btn suite-tool-btn ${showStickerTray ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => setShowStickerTray((prev) => !prev)}
                                    title="Custom Stickers (max 10)"
                                >
                                    <StickerIcon size={15} />
                                </button>
                                <label className="icon-box-btn suite-tool-btn clickable" title="Send Image">
                                    <ImageIcon size={15} />
                                    <input type="file" accept="image/*" onChange={handleChatImageUploads} hidden />
                                </label>
                            </div>
                            <button
                                type="button"
                                className={`icon-box-btn suite-tool-btn suite-tool-del ${deleteMode ? 'toast-error' : ''}`}
                                onClick={() => setDeleteMode((prev) => !prev)}
                                title="Toggle Delete Messages"
                            >
                                <TrashIcon size={14} />
                            </button>
                        </div>
                        <form className="suite-chat-form" onSubmit={handleSendChat}>
                            <input
                                type="text"
                                className="retro-input suite-chat-input"
                                placeholder="enter message..."
                                value={chatText}
                                onChange={(e) => handleRoomInputChange(e.target.value)}
                            />
                            <button type="submit" data-sfx="custom" className="icon-box-btn suite-send-btn" title="Send">
                                <SendIcon size={16} />
                            </button>
                        </form>
                    </div>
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
            {showRoomSettings && (
                <div className="modal-backdrop" onClick={() => setShowRoomSettings(false)}>
                    <div className="tui-modal suite-settings-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="notif-header">
                            <span className="hub-badge">[room_settings // {room.name}]</span>
                            <button
                                type="button"
                                className="icon-box-btn suite-close-btn"
                                onClick={() => setShowRoomSettings(false)}
                            >
                                ×
                            </button>
                        </div>
                        <div className="suite-modal-section">
                            <div className="suite-section-title">room wallpaper (max 3 uploads / 15m)</div>
                            <div className="suite-bg-controls">
                                <label className="switch-mode-btn suite-bg-btn clickable">
                                    <ImageIcon size={14} />
                                    <span>{roomBgUrl ? 'change wallpaper' : 'upload wallpaper'}</span>
                                    <input type="file" accept="image/*" onChange={handleBgUpload} hidden />
                                </label>
                                {roomBgUrl && (
                                    <button
                                        type="button"
                                        className="switch-mode-btn suite-bg-reset-btn"
                                        onClick={handleBgReset}
                                    >
                                        reset default
                                    </button>
                                )}
                            </div>
                            {isOwner && (
                                <label
                                    className={`adjust-row suite-blur-row ${!roomBgUrl ? 'suite-blur-disabled' : ''}`}
                                    title={!roomBgUrl ? 'Upload a room wallpaper to adjust blur' : 'Adjust room glass blur for everyone'}
                                >
                                    <span className="adjust-label">bg blur</span>
                                    <input
                                        type="range"
                                        min="0"
                                        max="24"
                                        step="1"
                                        disabled={!roomBgUrl}
                                        value={roomBgBlur}
                                        onChange={(e) => handleRoomBlurChange(Number(e.target.value))}
                                    />
                                    <span className="adjust-val">{roomBgBlur}px</span>
                                </label>
                            )}
                        </div>
                        {isOwner && (
                            <form className="suite-modal-section" onSubmit={handleSaveRoomDetails}>
                                <div className="suite-section-title">customize room (owner)</div>
                                <input
                                    type="text"
                                    className="retro-input"
                                    maxLength={20}
                                    value={editRoomName}
                                    onChange={(e) => setEditRoomName(e.target.value)}
                                    placeholder="Room name (max 20 chars)"
                                />
                                <div className="suite-bg-controls">
                                    <label className="switch-mode-btn suite-bg-btn clickable">
                                        <ImageIcon size={14} />
                                        <span>{editAvatarFile ? editAvatarFile.name.slice(0, 14) : 'change pfp'}</span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => setEditAvatarFile(e.target.files?.[0] || null)}
                                            hidden
                                        />
                                    </label>
                                    <label className="switch-mode-btn suite-bg-btn clickable">
                                        <ImageIcon size={14} />
                                        <span>{editBannerFile ? editBannerFile.name.slice(0, 14) : 'change banner'}</span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => setEditBannerFile(e.target.files?.[0] || null)}
                                            hidden
                                        />
                                    </label>
                                </div>
                                <button
                                    type="submit"
                                    className="enter-btn"
                                    disabled={
                                        savingRoomEdit ||
                                        (!editAvatarFile &&
                                            !editBannerFile &&
                                            editRoomName.trim() === room.name)
                                    }
                                >
                                    {savingRoomEdit ? 'saving...' : '[save room changes]'}
                                </button>
                            </form>
                        )}
                        {isOwner && (
                            <div className="suite-modal-section suite-danger-zone">
                                <div className="suite-section-title">owner actions</div>
                                {(() => {
                                    const otherMember = (room.members || []).find((m) => m.id !== user.id);
                                    return otherMember ? (
                                        <button
                                            type="button"
                                            className="switch-mode-btn"
                                            disabled={transferringOwner}
                                            onClick={() => handleTransferOwnership(otherMember)}
                                        >
                                            {transferringOwner
                                                ? 'transferring...'
                                                : `transfer ownership to @${otherMember.username}`}
                                        </button>
                                    ) : null;
                                })()}
                                <button
                                    type="button"
                                    className="switch-mode-btn suite-delete-btn"
                                    onClick={() => {
                                        setShowRoomSettings(false);
                                        setShowDeleteConfirm(true);
                                    }}
                                >
                                    delete room
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}
            {showStreamKeyModal && (
                <div className="modal-backdrop" onClick={() => setShowStreamKeyModal(false)}>
                    <div className="tui-modal suite-settings-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="notif-header">
                            <span className="hub-badge">[stream_key // whip & rtmp]</span>
                            <button
                                type="button"
                                className="icon-box-btn suite-close-btn"
                                onClick={() => setShowStreamKeyModal(false)}
                            >
                                ×
                            </button>
                        </div>
                        <p className="server-telemetry">
                            Compatible with any WHIP broadcaster (OBS 30+, Meld, GStreamer, Larix, FFmpeg) or RTMP (:1935).
                        </p>
                        <div className="suite-obs-field">
                            <span className="suite-section-title">whip server url</span>
                            <div className="suite-obs-row">
                                <code className="suite-obs-code" title={whipUrl}>{whipUrl}</code>
                                <button
                                    type="button"
                                    className="switch-mode-btn suite-obs-mini-btn"
                                    onClick={() => {
                                        navigator.clipboard.writeText(whipUrl);
                                        showToast('Copied WHIP URL', 'success');
                                    }}
                                >
                                    copy
                                </button>
                            </div>
                        </div>
                        <div className="suite-obs-field">
                            <span className="suite-section-title">bearer stream key (private to you)</span>
                            <div className="suite-obs-row">
                                <code className="suite-obs-code">
                                    {revealKey ? myStreamKey : '••••••••••••••••••••••••••••••••'}
                                </code>
                                <button
                                    type="button"
                                    className="switch-mode-btn suite-obs-mini-btn"
                                    onClick={() => setRevealKey((prev) => !prev)}
                                >
                                    {revealKey ? 'hide' : 'show'}
                                </button>
                                <button
                                    type="button"
                                    className="switch-mode-btn suite-obs-mini-btn"
                                    onClick={() => {
                                        navigator.clipboard.writeText(myStreamKey);
                                        showToast('Copied stream key', 'success');
                                    }}
                                >
                                    copy
                                </button>
                            </div>
                        </div>
                        <div className="suite-obs-footer">
                            <span className="server-telemetry">Rotating invalidates your previous key</span>
                            <button
                                type="button"
                                className="switch-mode-btn suite-obs-mini-btn suite-delete-btn"
                                onClick={handleResetStreamKey}
                            >
                                reset key
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {lightboxImage && (
                <div className="modal-backdrop" onClick={() => setLightboxImage(null)}>
                    <TiltCard
                        wrapperClassName="tilt-lightbox-wrap"
                        className="tilt-lightbox-card"
                        maxDeg={6}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <img
                            src={lightboxImage}
                            alt="Full view"
                            className="suite-lightbox-img"
                        />
                    </TiltCard>
                </div>
            )}
            {showAudioSettings && (
                <div className="modal-backdrop" onClick={() => setShowAudioSettings(false)}>
                    <div className="tui-modal suite-settings-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="notif-header">
                            <span className="hub-badge">[voice_&_audio]</span>
                            <button
                                type="button"
                                className="icon-box-btn suite-close-btn"
                                onClick={() => setShowAudioSettings(false)}
                                title="Close Audio Settings"
                            >
                                ×
                            </button>
                        </div>

                        <div className="suite-modal-section">
                            <div className="suite-section-title">microphone input</div>
                            <select
                                className="retro-input suite-invite-input"
                                value={selectedMicId}
                                onChange={(e) => selectMicDevice(e.target.value)}
                                title="Select microphone input device"
                            >
                                <option value="">system default microphone</option>
                                {micDevices.map((d, idx) => (
                                    <option key={d.deviceId || `mic-${idx}`} value={d.deviceId}>
                                        {d.label || `microphone ${idx + 1}`}
                                    </option>
                                ))}
                            </select>
                            <label className="suite-vol-control suite-modal-slider">
                                <span>mic gain ({Math.round(micGain * 100)}%)</span>
                                <input
                                    type="range"
                                    min="0"
                                    max="1.5"
                                    step="0.05"
                                    value={micGain}
                                    onChange={(e) => setMicGain(Number(e.target.value))}
                                />
                            </label>
                            <div className="suite-fps-group">
                                <button
                                    type="button"
                                    className={`switch-mode-btn suite-fps-btn ${micProcessing.noiseSuppression ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => toggleMicProcessing('noiseSuppression')}
                                >
                                    noise gate
                                </button>
                                <button
                                    type="button"
                                    className={`switch-mode-btn suite-fps-btn ${micProcessing.echoCancellation ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => toggleMicProcessing('echoCancellation')}
                                >
                                    echo cancel
                                </button>
                                <button
                                    type="button"
                                    className={`switch-mode-btn suite-fps-btn ${micProcessing.autoGainControl ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => toggleMicProcessing('autoGainControl')}
                                >
                                    auto gain
                                </button>
                            </div>
                        </div>

                        <div className="suite-modal-section">
                            <div className="suite-section-title">output levels</div>
                            <label className="suite-vol-control suite-modal-slider">
                                <span>partner voice ({Math.round(voiceVolume * 100)}%)</span>
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.05"
                                    value={voiceVolume}
                                    onChange={(e) => setVoiceVolume(Number(e.target.value))}
                                />
                            </label>
                            <label className="suite-vol-control suite-modal-slider">
                                <span>stage / stream ({Math.round(mediaVolume * 100)}%)</span>
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.05"
                                    value={mediaVolume}
                                    onChange={(e) => updateMediaVolume(Number(e.target.value))}
                                />
                            </label>
                        </div>
                    </div>
                </div>
            )}
            {reactPicker && createPortal(
                (() => {
                    const { msgId, isMine, rect } = reactPicker;
                    const estWidth = 216;
                    const estHeight = expandEmojiGrid ? 210 : 44;
                    const openBelow = rect.top < estHeight + 16;
                    const rawLeft = isMine ? rect.right - estWidth : rect.left;
                    const clampedLeft = Math.max(8, Math.min(rawLeft, window.innerWidth - estWidth - 8));
                    const posStyle = openBelow
                        ? { top: `${Math.min(rect.bottom + 6, window.innerHeight - estHeight - 8)}px`, left: `${clampedLeft}px` }
                        : { bottom: `${window.innerHeight - rect.top + 6}px`, left: `${clampedLeft}px` };
                    return (
                        <div className="msg-react-popover" style={posStyle}>
                            <div className="msg-react-bar">
                                {recentReactions.map((em) => (
                                    <button
                                        key={em}
                                        type="button"
                                        data-sfx="custom"
                                        className="msg-react-choice"
                                        onClick={() => handleToggleReaction(msgId, em)}
                                    >
                                        {em}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    className={`msg-react-more-btn ${expandEmojiGrid ? 'msg-react-more-active' : ''}`}
                                    onClick={() => setExpandEmojiGrid((prev) => !prev)}
                                    title={expandEmojiGrid ? 'Less emojis' : 'More emojis'}
                                >
                                    {expandEmojiGrid ? '−' : '⋯'}
                                </button>
                            </div>
                            {expandEmojiGrid && (
                                <div className="msg-react-grid">
                                    {ALL_REACTION_EMOJIS.map((em) => (
                                        <button
                                            key={em}
                                            type="button"
                                            data-sfx="custom"
                                            className="msg-react-choice"
                                            onClick={() => handleToggleReaction(msgId, em)}
                                        >
                                            {em}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })(),
                document.body
            )}
        </div>
    );
}