import { useState, useEffect, useRef, useCallback } from "react";
import { io } from "socket.io-client";
import { getLoginAttempts, logout } from "../api/auth.js";
import ProfileModal from "./ProfileModal.jsx";
import CreateRoomModal from "./CreateRoomModal.jsx";
import RoomSuite from "./RoomSuite.jsx";
import LoadingDots from "./LoadingDots.jsx";
import { getProfile } from "../api/profile.js";
import usePresence from "../hooks/usePresence.js";
import {
    getFriends,
    getFriendRequests,
    sendFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
} from "../api/friends.js";
import {
    getRooms,
    getRoomInvites,
    acceptRoomInvite,
    rejectRoomInvite,
} from "../api/rooms.js";
import { UsersIcon, SettingsIcon, UserPlusIcon, BellIcon } from "./Icons.jsx";
export default function MainHub({ user, healthStatus, uptime, onLogout }) {
    const [myProfile, setMyProfile] = useState(user);
    const [friends, setFriends] = useState([]);
    const [requests, setRequests] = useState([]);
    const [rooms, setRooms] = useState([]);
    const [roomInvites, setRoomInvites] = useState([]);
    const [activeCounts, setActiveCounts] = useState({});
    const [activeRoom, setActiveRoom] = useState(null);
    const [showCreateRoom, setShowCreateRoom] = useState(false);
    const [showFriends, setShowFriends] = useState(false);
    const [showNotifications, setShowNotifications] = useState(false);
    const [selectedProfile, setSelectedProfile] = useState(null);
    const [canEditModal, setCanEditModal] = useState(false);
    const [attempts, setAttempts] = useState([]);
    const [friendSearch, setFriendSearch] = useState('');
    const [toast, setToast] = useState(null);
    const [socket, setSocket] = useState(null);
    const myStatus = usePresence();
    const toastTimerRef = useRef(null);
    const showToast = useCallback((message, type = 'success') => {
        setToast({ message, type });
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    }, []);
    async function refreshSocialData() {
        try {
            const [friendsData, requestsData, roomsData, invitesData] = await Promise.all([
                getFriends(),
                getFriendRequests(),
                getRooms(),
                getRoomInvites(),
            ]);
            setFriends(friendsData.friends);
            setRequests(requestsData.requests);
            setRooms(roomsData.rooms);
            setRoomInvites(invitesData.invites);
        } catch {
            // Silent background refresh
        }
    }
    useEffect(() => {
        let cancelled = false;
        function loadSocial() {
            Promise.all([getFriends(), getFriendRequests(), getRooms(), getRoomInvites()])
                .then(([friendsData, requestsData, roomsData, invitesData]) => {
                    if (cancelled) return;
                    setFriends(friendsData.friends);
                    setRequests(requestsData.requests);
                    setRooms(roomsData.rooms);
                    const urlRoomId = new URLSearchParams(window.location.search).get('room');
                    if (urlRoomId) {
                        const found = roomsData.rooms.find((r) => String(r.id) === urlRoomId);
                        if (found) setActiveRoom((prev) => prev || found);
                    }
                    setRoomInvites(invitesData.invites);
                })
                .catch(() => { });
        }
        getProfile(user.username)
            .then((data) => {
                if (!cancelled) setMyProfile(data.profile);
            })
            .catch(() => { });
        if (user.role === 'admin') {
            getLoginAttempts()
                .then((data) => {
                    if (!cancelled) setAttempts(data.attempts.slice(0, 4));
                })
                .catch(() => { });
        }
        loadSocial();
        const interval = setInterval(loadSocial, 8000);
        const newSocket = io({ withCredentials: true });
        newSocket.on('connect', () => {
            if (!cancelled) setSocket(newSocket);
        });
        newSocket.on('rooms:counts', (counts) => {
            if (!cancelled) setActiveCounts(counts || {});
        });
        return () => {
            cancelled = true;
            clearInterval(interval);
            newSocket.disconnect();
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, [user.username, user.role]);
    async function handleLogout() {
        await logout();
        onLogout();
    }
    async function handleAddFriend(e) {
        e.preventDefault();
        const username = friendSearch.trim();
        if (!username) return;
        try {
            const data = await sendFriendRequest(username);
            setFriendSearch('');
            showToast(data.message, 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    async function handleAcceptFriend(requestId, username) {
        try {
            await acceptFriendRequest(requestId);
            await refreshSocialData();
            setShowFriends(true);
            showToast(`Added @${username} as a friend`, 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    async function handleRejectFriend(requestId) {
        try {
            await rejectFriendRequest(requestId);
            await refreshSocialData();
            showToast('Friend request declined', 'error');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    async function handleAcceptRoomInvite(inviteId, roomName) {
        try {
            await acceptRoomInvite(inviteId);
            await refreshSocialData();
            showToast(`Joined room "${roomName}"!`, 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    async function handleRejectRoomInvite(inviteId) {
        try {
            await rejectRoomInvite(inviteId);
            await refreshSocialData();
            showToast('Room invite declined', 'error');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    const userInitials = user.username.slice(0, 2).toUpperCase();
    const totalNotifications = requests.length + roomInvites.length;
    function getStatus(profile) {
        if (!profile) return 'offline';
        if (profile.id === user.id) return myStatus;
        const live = friends.find((f) => f.id === profile.id);
        return live?.status || 'offline';
    }

    function enterRoom(room) {
        setActiveRoom(room);
        window.history.replaceState(null, '', `?room=${room.id}`);
    }
    function leaveRoom() {
        setActiveRoom(null);
        window.history.replaceState(null, '', window.location.pathname);
        refreshSocialData();
    }
    return (

        <div className="hub-outer">
            {/* Top Outer Pill */}
            {!activeRoom && (

                <div className="hub-topbar">
                    <div className="top-pill top-pill-flush">
                        ● loyana // <span className="main_hub">{activeRoom ? 'suite' : 'main_hub'}</span>
                        <LoadingDots />
                    </div>
                    {user.role === 'admin' && (
                        <span className="server-telemetry">
                            server: {healthStatus === 'online' ? `online (${uptime}s)` : healthStatus}
                        </span>
                    )}
                </div>
            )}
            {activeRoom ? (
                <RoomSuite
                    room={activeRoom}
                    user={user}
                    myStatus={myStatus}
                    socket={socket}
                    onLeaveRoom={leaveRoom}
                    onRoomDeleted={(deletedId) => {
                        setRooms((prev) => prev.filter((r) => r.id !== deletedId));
                        window.history.replaceState(null, '', window.location.pathname);
                        setActiveRoom(null);
                    }}
                    onOpenProfile={(member) => {
                        setCanEditModal(false);
                        setSelectedProfile(member);
                    }}
                    showToast={showToast}
                />
            ) : (
                <div className="hub-layout">
                    {/* Narrow Left Rail */}
                    <div className="left-rail">
                        <div className="rail-section">
                            <button
                                type="button"
                                className={`icon-box-btn ${showFriends ? 'icon-box-btn-active' : ''}`}
                                onClick={() => setShowFriends((prev) => !prev)}
                                title="Toggle Friends List"
                            >
                                <UsersIcon />
                            </button>
                            {showFriends && (
                                <div className="friend-list-box">
                                    {friends.length === 0 ? (
                                        <span className="friends-empty">. . .</span>
                                    ) : (
                                        friends.map((friend) => (
                                            <button
                                                key={friend.id}
                                                type="button"
                                                className="avatar-circle"
                                                onClick={() => {
                                                    setCanEditModal(false);
                                                    setSelectedProfile(friend);
                                                }}
                                                title={`@${friend.username}`}
                                            >
                                                <span className={`status-dot dot-${getStatus(friend)}`} />
                                                {friend.avatarUrl ? (
                                                    <img src={friend.avatarUrl} alt="" draggable="false" className="avatar-img" />
                                                ) : (
                                                    friend.username.slice(0, 2).toUpperCase()
                                                )}
                                            </button>
                                        ))
                                    )}
                                </div>
                            )}
                        </div>
                        {/* Bottom of Left Rail */}
                        <div className="rail-section">
                            <button
                                type="button"
                                className={`icon-box-btn ${showNotifications ? 'icon-box-btn-active' : ''}`}
                                onClick={() => {
                                    refreshSocialData();
                                    setShowNotifications(true);
                                }}
                                title="Notifications"
                            >
                                <BellIcon />
                                {totalNotifications > 0 && (
                                    <span className="notif-badge">{totalNotifications}</span>
                                )}
                            </button>
                            <button
                                type="button"
                                className="icon-box-btn"
                                onClick={() => {
                                    setCanEditModal(true);
                                    setSelectedProfile(myProfile);
                                }}
                                title="Settings & Profile"
                            >
                                <SettingsIcon />
                            </button>
                            <button
                                type="button"
                                className="avatar-circle"
                                onClick={() => {
                                    setCanEditModal(false);
                                    setSelectedProfile(myProfile);
                                }}
                                title="Click to open your profile"
                            >
                                {myProfile.avatarUrl ? (
                                    <img src={myProfile.avatarUrl} alt="" draggable="false" className="avatar-img" />
                                ) : (
                                    userInitials
                                )}
                                <span className={`status-dot dot-${getStatus(myProfile)}`} />
                            </button>
                            <span className="role-pill">{user.role}</span>
                        </div>
                    </div>
                    {/* Right Main Area */}
                    <div className="hub-main-col">
                        <div className="rooms-window">
                            <div className="window-header">
                                <span className="hub-badge">● rooms</span>
                                <form className="add-friend-form" onSubmit={handleAddFriend}>
                                    <input
                                        type="text"
                                        className="retro-input friend-search-input"
                                        placeholder="add friend by username..."
                                        value={friendSearch}
                                        onChange={(e) => setFriendSearch(e.target.value)}
                                    />
                                    <button type="submit" className="icon-box-btn" title="Send Friend Request">
                                        <UserPlusIcon />
                                    </button>
                                </form>
                            </div>
                            {/* Dynamic Room Cards Grid */}
                            <div className="rooms-body">
                                {rooms.length === 0 ? (
                                    <div className="rooms-empty-state">
                                        <strong>No rooms created yet
                                            <span className="wave-dot">.</span>
                                            <span className="wave-dot">.</span>
                                            <span className="wave-dot">.</span>
                                            <span className="wave-dot">.</span>
                                        </strong>
                                    </div>
                                ) : (
                                    <div className="rooms-grid">
                                        {rooms.map((room) => {
                                            const activeCount = activeCounts[room.id] || 0;
                                            const isRoomActive = activeCount > 0;
                                            return (
                                                <div
                                                    key={room.id}
                                                    className="room-card clickable"
                                                    onClick={() => enterRoom(room)}
                                                >
                                                    <div className="room-banner">
                                                        {room.bannerUrl && (
                                                            <img src={room.bannerUrl} alt="" className="modal-banner-img" />
                                                        )}
                                                        <span />
                                                        <span className={`role-pill-room ${isRoomActive ? 'role-pill-online' : 'role-pill-muted'}`}>
                                                            {isRoomActive ? '● active' : 'offline'}
                                                        </span>
                                                    </div>
                                                    <div className="room-card-body">
                                                        <div className="room-icon-overlap">
                                                            {room.avatarUrl ? (
                                                                <img src={room.avatarUrl} alt="" className="avatar-img" />
                                                            ) : (
                                                                room.name.slice(0, 2).toUpperCase()
                                                            )}
                                                        </div>
                                                        <div className="room-meta">
                                                            <div className="room-title">{room.name}</div>
                                                            <div className="text-muted">{activeCount}/2 active</div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                            {/* Bottom Right: Create Room Button (Limited to 2 rooms) */}
                            <div className="rooms-footer">
                                <span className="text-muted">limit: {rooms.length}/2 rooms</span>
                                <button
                                    type="button"
                                    disabled={rooms.length >= 2}
                                    className="switch-mode-btn create-room-btn"
                                    onClick={() => setShowCreateRoom(true)}
                                >
                                    {rooms.length >= 2 ? 'Max 2 Rooms' : 'Create Room +'}
                                </button>
                            </div>
                        </div>
                        {/* Bottom Security Audit Log Bar (Admin Only!) */}
                        {user.role === 'admin' && (
                            <div className="audit-bar">
                                <div className="audit-header">
                                    <span className="hub-badge">[security_audit_log]</span>
                                    <span className="text-muted">admin only</span>
                                </div>
                                <div className="audit-list">
                                    {attempts.length === 0 ? (
                                        <span>No login attempts recorded yet.</span>
                                    ) : (
                                        attempts.map((a) => (
                                            <span key={a.id}>
                                                <b className={a.success ? 'audit-ok' : 'audit-fail'}>
                                                    {a.success ? '[OK]' : '[FAIL]'}
                                                </b>{' '}
                                                {a.email_attempted} ({a.ip}) ({a.id})
                                            </span>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
            {/* Notification Center Popup (Friend Requests + Room Invites) */}
            {showNotifications && (
                <div className="modal-backdrop" onClick={() => setShowNotifications(false)}>
                    <div className="notif-popover" onClick={(e) => e.stopPropagation()}>
                        <div className="notif-header">
                            <span className="hub-badge">[notifications]</span>
                            <span className="server-telemetry">{totalNotifications} pending</span>
                        </div>
                        <div className="notif-list">
                            {totalNotifications === 0 ? (
                                <p className="notif-empty">No new notifications.</p>
                            ) : (
                                <>
                                    {requests.map((reqItem) => (
                                        <div key={`friend-${reqItem.requestId}`} className="notif-item">
                                            <div className="notif-user">
                                                <div className="notif-avatar">
                                                    {reqItem.avatarUrl ? (
                                                        <img src={reqItem.avatarUrl} alt="" className="avatar-img" />
                                                    ) : (
                                                        reqItem.username.slice(0, 2).toUpperCase()
                                                    )}
                                                </div>
                                                <div>
                                                    <div className="room-title">{reqItem.displayName}</div>
                                                    <div className="server-telemetry">friend req from @{reqItem.username}</div>
                                                </div>
                                            </div>
                                            <div className="notif-actions">
                                                <button
                                                    type="button"
                                                    className="enter-btn notif-action-btn"
                                                    onClick={() => handleAcceptFriend(reqItem.requestId, reqItem.username)}
                                                >
                                                    accept
                                                </button>
                                                <button
                                                    type="button"
                                                    className="switch-mode-btn notif-action-btn"
                                                    onClick={() => handleRejectFriend(reqItem.requestId)}
                                                >
                                                    reject
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                    {roomInvites.map((inv) => (
                                        <div key={`room-${inv.inviteId}`} className="notif-item">
                                            <div className="notif-user">
                                                <div className="notif-avatar">
                                                    {inv.roomAvatarUrl ? (
                                                        <img src={inv.roomAvatarUrl} alt="" className="avatar-img" />
                                                    ) : (
                                                        inv.roomName.slice(0, 2).toUpperCase()
                                                    )}
                                                </div>
                                                <div>
                                                    <div className="room-title">{inv.roomName}</div>
                                                    <div className="server-telemetry">room invite from @{inv.inviterUsername}</div>
                                                </div>
                                            </div>
                                            <div className="notif-actions">
                                                <button
                                                    type="button"
                                                    className="enter-btn notif-action-btn"
                                                    onClick={() => handleAcceptRoomInvite(inv.inviteId, inv.roomName)}
                                                >
                                                    accept
                                                </button>
                                                <button
                                                    type="button"
                                                    className="switch-mode-btn notif-action-btn"
                                                    onClick={() => handleRejectRoomInvite(inv.inviteId)}
                                                >
                                                    reject
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
            {/* Create Room Modal*/}
            <CreateRoomModal
                key={showCreateRoom ? 'create-open' : 'create-closed'}
                user={user}
                isOpen={showCreateRoom}
                onClose={() => setShowCreateRoom(false)}
                onRoomCreated={(newRoom) => {
                    setRooms((prev) => [...prev, newRoom]);
                    showToast(`Created room "${newRoom.name}"!`, 'success');
                }}
            />
            {/* Toast Message */}
            {toast && (
                <div className={`toast-banner ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>
                    {toast.type === 'error' ? '[!] ' : '[OK] '}
                    {toast.message}
                </div>
            )}
            {/* Profile Popover Modal */}
            <ProfileModal
                key={selectedProfile ? `${selectedProfile.id}-${canEditModal}` : 'closed'}
                profileUser={selectedProfile}
                status={getStatus(selectedProfile)}
                canEdit={canEditModal}
                onClose={() => setSelectedProfile(null)}
                onLogout={handleLogout}
                onProfileSaved={(updated) => {
                    setMyProfile(updated);
                    setSelectedProfile(updated);
                }}
            />
        </div>
    );
}