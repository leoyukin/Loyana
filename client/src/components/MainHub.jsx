import { useState, useEffect, useRef } from "react";
import { getLoginAttempts, logout } from "../api/auth.js";
import ProfileModal from "./ProfileModal.jsx";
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

import { UsersIcon, SettingsIcon, UserPlusIcon, BellIcon } from "./Icons.jsx";
export default function MainHub({ user, healthStatus, uptime, onLogout }) {
    const [myProfile, setMyProfile] = useState(user);
    const [friends, setFriends] = useState([]);
    const [requests, setRequests] = useState([]);
    const [showFriends, setShowFriends] = useState(false);
    const [showNotifications, setShowNotifications] = useState(false);
    const [selectedProfile, setSelectedProfile] = useState(null);
    const [canEditModal, setCanEditModal] = useState(false);
    const [attempts, setAttempts] = useState([]);
    const [friendSearch, setFriendSearch] = useState('');
    const [toast, setToast] = useState(null);
    const myStatus = usePresence();
    const toastTimerRef = useRef(null);
    function showToast(message, type = 'success') {
        setToast({ message, type });
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    }
    async function refreshSocialData() {
        try {
            const [friendsData, requestsData] = await Promise.all([
                getFriends(),
                getFriendRequests(),
            ]);
            setFriends(friendsData.friends);
            setRequests(requestsData.requests);
        } catch {
            // Silence
        }
    }
    useEffect(() => {
        let cancelled = false;
        function loadSocial() {
            Promise.all([getFriends(), getFriendRequests()])
                .then(([friendsData, requestsData]) => {
                    if (cancelled) return;
                    setFriends(friendsData.friends);
                    setRequests(requestsData.requests);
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
        return () => {
            cancelled = true;
            clearInterval(interval);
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
    async function handleAccept(requestId, username) {
        try {
            await acceptFriendRequest(requestId);
            await refreshSocialData();
            setShowFriends(true);
            showToast(`Added @${username} as a friend`, 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    async function handleReject(requestId) {
        try {
            await rejectFriendRequest(requestId);
            await refreshSocialData();
            showToast('Friend request declined', 'error');
        } catch (err) {
            showToast(err.message, 'error');
        }
    }
    const userInitials = user.username.slice(0, 2).toUpperCase();
    const canUseNeko = user.role === 'admin' || user.role === 'trusted';
    function getStatus(profile) {
        if (!profile) return 'offline';
        if (profile.id === user.id) return myStatus;
        const live = friends.find((f) => f.id === profile.id);
        return live?.status || 'offline';
    }
    return (
        <div className="hub-outer">
            {/* Top Outer Pill */}
            <div className="hub-topbar">
                <div className="top-pill top-pill-flush">
                    ● loyana // <span className="main_hub">main_hub</span>
                    <LoadingDots />
                </div>
                {user.role === 'admin' && (
                    <span className="server-telemetry">
                        server: {healthStatus === 'online' ? `online (${uptime}s)` : healthStatus}
                    </span>
                )}
            </div>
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
                    {/* Bottom of Left Rail*/}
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
                            {requests.length > 0 && (
                                <span className="notif-badge">{requests.length}</span>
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
                {/* Right Main Area*/}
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
                        {/* Room Cards Grid */}
                        <div className="rooms-body">
                            <div className="rooms-grid">
                                {/* Room Card 1 */}
                                <div className="room-card">
                                    <div className="room-banner">
                                        <span className="role-pill-room role-pill-muted">offline</span>
                                    </div>
                                    <div className="room-card-body">
                                        <div className="room-icon-overlap">R1</div>
                                        <div className="room-meta">
                                            <div className="room-title">Chill Corner</div>
                                            <div className="text-muted">0/2 active</div>
                                        </div>
                                    </div>
                                </div>
                                {/* Room Card 2 (Neko Access) */}
                                <div className={`room-card ${canUseNeko ? 'room-card' : ''}`}>
                                    <div className="room-banner">
                                        <span className="role-pill-room role-pill-online">● online</span>
                                    </div>
                                    <div className="room-card-body">
                                        <div className="room-icon-overlap">NK</div>
                                        <div className="room-meta">
                                            <div className="room-title">
                                                Late Night Lounge
                                            </div>
                                            <div className="text-muted">
                                                {canUseNeko ? '0/2 active' : 'Trusted & Admin only'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Bottom Right */}
                        <div className="rooms-footer">
                            <span className="text-muted">limit: max 2 rooms</span>
                            <button type="button" className="switch-mode-btn create-room-btn">
                                Create Room +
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
            {/* Notification Center Popup */}
            {showNotifications && (
                <div className="modal-backdrop" onClick={() => setShowNotifications(false)}>
                    <div className="notif-popover" onClick={(e) => e.stopPropagation()}>
                        <div className="notif-header">
                            <span className="hub-badge">[notifications]</span>
                            <span className="server-telemetry">{requests.length} pending</span>
                        </div>
                        <div className="notif-list">
                            {requests.length === 0 ? (
                                <p className="notif-empty">No new friend requests.</p>
                            ) : (
                                requests.map((reqItem) => (
                                    <div key={reqItem.requestId} className="notif-item">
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
                                                <div className="server-telemetry">@{reqItem.username}</div>
                                            </div>
                                        </div>
                                        <div className="notif-actions">
                                            <button
                                                type="button"
                                                className="enter-btn notif-action-btn"
                                                onClick={() => handleAccept(reqItem.requestId, reqItem.username)}
                                            >
                                                accept
                                            </button>
                                            <button
                                                type="button"
                                                className="switch-mode-btn notif-action-btn"
                                                onClick={() => handleReject(reqItem.requestId)}
                                            >
                                                reject
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}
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