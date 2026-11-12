import { useState, useEffect } from "react";
import { getLoginAttempts, logout } from "../api/auth.js";
import ProfileModal from "./ProfileModal.jsx";
import { getProfile } from "../api/profile.js";
import { UsersIcon, SettingsIcon } from "./Icons.jsx";

const DEMO_FRIENDS = [
    {
        id: 901,
        username: 'shiro_dev',
        displayName: 'Shiro',
        role: 'trusted',
        statusClass: 'status-online',
        bio: 'Trusted friend'
    },
    {
        id: 902,
        username: 'sleepy_kuro',
        displayName: 'kuro',
        role: 'member',
        statusClass: 'status-warm',
        bio: 'Most likely sleeping'
    },
];

export default function MainHub({ user, healthStatus, uptime, onLogout }) {
    const [myProfile, setMyProfile] = useState(user);
    const [selectedProfile, setSelectedProfile] = useState(null);
    const [canEditModal, setCanEditModal] = useState(false);
    const [attempts, setAttempts] = useState([]);
    const [friendSearch, setFriendSearch] = useState('');

    useEffect(() => {
        getProfile(user.username)
            .then((data) => setMyProfile(data.profile))
            .catch(() => { });
        if (user.role === 'admin') {
            getLoginAttempts()
                .then((data) => setAttempts(data.attempts.slice(0, 4)))
                .catch(() => { });
        }
    }, [user.username, user.role]);

    async function handleLogout() {
        await logout();
        onLogout();
    }

    const userInitials = user.username.slice(0, 2).toUpperCase();
    const canUseNeko = user.role === 'admin' || user.role === 'trusted';

    return (
        <div className="hub-outer">
            {/* Top Outer Pill */}
            <div className="hub-topbar">
                <div className="top-pill top-pill-flush">
                    loyana // main_hub
                    <span className="wave-dot">.</span>
                    <span className="wave-dot">.</span>
                    <span className="wave-dot">.</span>
                </div>
                <span className="server-telemetry">
                    server: {healthStatus === 'online' ? `online (${uptime}s)` : healthStatus}
                </span>
            </div>

            <div className="hub-layout">
                {/* Narrow Left Rail */}
                <div className="left-rail">
                    <div className="rail-section">
                        <div className="hub-badge" title="Added Friend Hub">
                            <UsersIcon />
                        </div>
                        <div className="friend-list-box">
                            {DEMO_FRIENDS.map((friend) => (
                                <button
                                    key={friend.id}
                                    type="button"
                                    className={`avatar-circle ${friend.role === 'trusted' ? 'avatar-trusted' : ''}`}
                                    onClick={() => {
                                        setCanEditModal(false);
                                        setSelectedProfile(friend);
                                    }}
                                    title={`@${friend.username}`}
                                >
                                    {friend.username.slice(0, 2).toUpperCase()}
                                    <span className={`status-dot ${friend.statusClass}`} />
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Bottom of Left Rail: Settings + Your Mini PFP + Role Pill */}
                    <div className="rail-section">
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
                            <span className="status-dot status-online" />
                        </button>
                        <span className="role-pill">{user.role}</span>
                    </div>
                </div>

                {/* Right Main Area: Rooms Window + Bottom Security Audit Log */}
                <div className="hub-main-col">
                    <div className="rooms-window">
                        <div>
                            <div className="window-header">
                                <span className="hub-badge">Rooms</span>
                                <input
                                    type="text"
                                    className="retro-input friend-search-input"
                                    placeholder="search to add friend..."
                                    value={friendSearch}
                                    onChange={(e) => setFriendSearch(e.target.value)}
                                />
                            </div>

                            {/* Room Cards Grid */}
                            <div className="rooms-grid">
                                {/* Room Card 1 */}
                                <div className="room-card">
                                    <div className="room-banner">
                                        <span />
                                        <span className="role-pill role-pill-muted">offline</span>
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
                                <div className={`room-card ${canUseNeko ? 'room-card-neko' : ''}`}>
                                    <div className="room-banner">
                                        <span className="role-pill role-pill-warm">
                                            {canUseNeko ? '✨ GIF Banner' : '🔒 Restricted'}
                                        </span>
                                        <span className="role-pill role-pill-online">● online</span>
                                    </div>
                                    <div className="room-card-body">
                                        <div className="room-icon-overlap">🦊</div>
                                        <div className="room-meta">
                                            <div className="room-title-neko">
                                                Late Night Lounge (Neko Access)
                                            </div>
                                            <div className="text-muted">
                                                {canUseNeko ? 'Virtual Browser Unlocked' : 'Trusted & Admin only'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Bottom Right: Create Room Button (Limited to 2 rooms) */}
                        <div className="rooms-footer">
                            <span className="text-muted">limit: max 2 rooms</span>
                            <button type="button" className="switch-mode-btn create-room-btn">
                                Create Room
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
                                            {a.email_attempted} ({a.ip})
                                        </span>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Profile Popover Modal */}
            <ProfileModal
                key={selectedProfile ? `${selectedProfile.id}-${canEditModal}` : 'closed'}
                profileUser={selectedProfile}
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