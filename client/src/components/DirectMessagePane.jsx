import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { getDirectMessages, uploadDmImage } from '../api/dms.js';
import { getStickers, uploadSticker, deleteSticker } from '../api/rooms.js';
import TiltCard from './TiltCard.jsx';
import { playSfx } from '../utils/sfx.js';
import { SendIcon, TrashIcon, GhostIcon, ImageIcon, StickerIcon } from './Icons.jsx';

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

export default function DirectMessagePane({
    user,
    friend,
    friendStatus,
    socket,
    onClose,
    onOpenProfile,
    showToast,
}) {
    const [messages, setMessages] = useState([]);
    const [stickers, setStickers] = useState([]);
    const [chatText, setChatText] = useState('');
    const [showStickerTray, setShowStickerTray] = useState(false);
    const [deleteMode, setDeleteMode] = useState(false);
    const [lightboxImage, setLightboxImage] = useState(null);
    const [friendTyping, setFriendTyping] = useState(false);
    const chatFeedRef = useRef(null);
    const typingTimeoutRef = useRef(null);
    const isTypingRef = useRef(false);

    // Conversation history & stickers 
    useEffect(() => {
        let cancelled = false;
        Promise.all([getDirectMessages(friend.id), getStickers()])
            .then(([dmData, stickerData]) => {
                if (cancelled) return;
                setMessages(dmData.messages || []);
                setStickers(stickerData.stickers || []);
            })
            .catch((err) => {
                if (!cancelled) showToast(err.message, 'error');
            });

        return () => {
            cancelled = true;
        };
    }, [friend.id, showToast]);

    // Auto-scroll 
    useEffect(() => {
        if (chatFeedRef.current) {
            chatFeedRef.current.scrollTop = chatFeedRef.current.scrollHeight;
        }
    }, [messages]);

    //  Live DM socket 
    useEffect(() => {
        if (!socket) return undefined;

        function handleIncomingDm(msg) {
            const belongsToThread =
                (msg.senderId === friend.id && msg.recipientId === user.id)
                || (msg.senderId === user.id && msg.recipientId === friend.id);
            if (!belongsToThread) return;

            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
            if (msg.senderId === friend.id) {
                playSfx('receive');
                socket.emit('dm:read', { friendId: friend.id });
            }
        }

        function handleDeletedDm({ id, deletedAt }) {
            setMessages((prev) =>
                prev.map((m) =>
                    m.id === id
                        ? { ...m, content: null, stickerUrl: null, imageUrl: null, deletedAt }
                        : m
                )
            );
        }

        function handleDmError({ error }) {
            showToast(error || 'Direct message failed', 'error');
        }

        function handleDmTyping({ userId, typing }) {
            if (Number(userId) === Number(friend.id)) {
                setFriendTyping(Boolean(typing));
            }
        }

        socket.on('dm:message', handleIncomingDm);
        socket.on('dm:message_deleted', handleDeletedDm);
        socket.on('dm:error', handleDmError);
        socket.on('dm:typing', handleDmTyping);

        return () => {
            socket.off('dm:message', handleIncomingDm);
            socket.off('dm:message_deleted', handleDeletedDm);
            socket.off('dm:error', handleDmError);
            socket.off('dm:typing', handleDmTyping);
            setFriendTyping(false);
        };
    }, [socket, friend.id, user.id, showToast]);

    function emitDmTyping(nextTyping) {
        if (!socket) return;
        if (isTypingRef.current !== nextTyping) {
            isTypingRef.current = nextTyping;
            socket.emit('dm:typing', { friendId: friend.id, typing: nextTyping });
        }
    }

    function handleDmInputChange(val) {
        setChatText(val);
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        if (val.trim()) {
            emitDmTyping(true);
            typingTimeoutRef.current = setTimeout(() => emitDmTyping(false), 2200);
        } else {
            emitDmTyping(false);
        }
    }

    function handleSendText(e) {
        e.preventDefault();
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        emitDmTyping(false);
        const text = chatText.trim();
        if (!text || !socket) return;
        playSfx('send');
        socket.emit('dm:send', { recipientId: friend.id, content: text });
        setChatText('');
    }

    function handleSendSticker(fileUrl) {
        if (!socket) return;
        playSfx('send');
        socket.emit('dm:send', { recipientId: friend.id, stickerUrl: fileUrl });
        setShowStickerTray(false);
    }

    async function handleStickerUpload(e) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
            const data = await uploadSticker(file);
            setStickers((prev) => [data.sticker, ...prev]);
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

    async function sendImageFile(file) {
        if (!file) return;
        try {
            const data = await uploadDmImage(friend.id, file);
            if (data?.message) {
                setMessages((prev) =>
                    prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
                );
            }
        } catch (err) {
            showToast(err.message, 'error');
        }
    }

    function handleImageInput(e) {
        const file = e.target.files?.[0];
        e.target.value = '';
        sendImageFile(file);
    }

    function handlePaste(e) {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
            if (item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (file) {
                    e.preventDefault();
                    sendImageFile(file);
                }
                break;
            }
        }
    }

    function handleDeleteMessage(messageId) {
        socket?.emit('dm:delete', { messageId });
    }

    return (
        <aside className="dm-pane">
            <div className="suite-col-header dm-pane-header">
                <button
                    type="button"
                    className="dm-header-identity clickable"
                    onClick={() => onOpenProfile(friend)}
                    title={`View @${friend.username}'s profile`}
                >
                    <div className="avatar-circle dm-header-avatar">
                        <img src={friend.avatarUrl || '/default-avatar.svg'} alt="" className="avatar-img" />
                        <span className={`status-dot dot-${friendStatus}`} />
                    </div>
                    <span className="room-title">@{friend.username}</span>
                    <span className="server-telemetry">· {friendStatus}</span>
                </button>
                <button
                    type="button"
                    className="icon-box-btn suite-close-btn"
                    onClick={onClose}
                    title="Close Direct Messages"
                >
                    ×
                </button>
            </div>

            <div className="suite-chat-feed" ref={chatFeedRef}>
                {messages.length === 0 ? (
                    <div className="dm-empty-hint">
                        start a private conversation with @{friend.username}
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
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            <div className="suite-chat-footer-wrap">
                <div className="suite-chat-footer">
                    <div
                        className={`typing-indicator ${friendTyping ? 'typing-indicator-visible' : ''}`}
                        aria-live="polite"
                        aria-hidden={!friendTyping}
                    >
                        @{friend.username} is typing<span className="wave-dot">.</span><span className="wave-dot">.</span><span className="wave-dot">.</span>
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
                                <input type="file" accept="image/*" onChange={handleImageInput} hidden />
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
                    <form className="suite-chat-form" onSubmit={handleSendText}>
                        <input
                            type="text"
                            className="retro-input suite-chat-input"
                            placeholder={`message @${friend.username}...`}
                            value={chatText}
                            onChange={(e) => handleDmInputChange(e.target.value)}
                            onPaste={handlePaste}
                        />
                        <button type="submit" data-sfx="custom" className="icon-box-btn suite-send-btn" title="Send">
                            <SendIcon size={16} />
                        </button>
                    </form>
                </div>
            </div>

            {lightboxImage && createPortal(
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
                </div>,
                document.body
            )}
        </aside>
    );
}
