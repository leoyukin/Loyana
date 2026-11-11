import { useState, useEffect } from "react";
import { getLoginAttempts, logout } from "../api/auth.js";
import ProfileModal from "./ProfileModal.jsx";

const DEMO_FRIENDS = [
    {
        id: 901,
        username: 'shiro_dev',
        displayName: 'Shiro',
        role: 'trusted',
        statusColor: 'var(--status-online)',
        bio: 'Trusted friend'
    },
    {
        id: 902,
        username: 'sleepy_kuro',
        displayName: 'kuro',
        role: 'member',
        statusColor: 'var(--accent-warm)',
        bio: 'Most likely sleeping'
    },
];

export default function MainHub({ user, healthStatus, uptime, onLogout }) {
    const [selectedProfile, setSelectedProfile] = useState(null);
    const [attempts, setAttempts] = useState([]);
    const [friendSearch, setFriendSearch] = useState('');
    // If logged-in user is admin, load the security audit log from GET /api/auth/login-attempts
    useEffect(() => {
        if (user.role === 'admin') {
            getLoginAttempts()
                .then((data) => setAttempts(data.attempts.slice(0, 4)))
                .catch(() => { });
        }
    }, [user.role]);
    async function handleLogout() {
        await logout();
        onLogout();
    }
    const userInitials = user.username.slice(0, 2).toUpperCase();
    const canUseNeko = user.role === 'admin' || user.role === 'trusted';
    return (
        <div className="hub-outer">
            {/* Top Outer Pill */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <div className="top-pill" style={{ marginBottom: 0 }}>
                    loyana // main_hub
                    <span className="wave-dot">.</span>
                    <span className="wave-dot">.</span>
                    <span className="wave-dot">.</span>
                </div>
                <span style={{ fontSize: '0.55rem', color: 'var(--text-muted)' }}>
                    server: {healthStatus === 'online' ? `online (${uptime}s)` : healthStatus}
                </span>
            </div>
            <div className="hub-layout">
                {/* Narrow Left Rail from Sketch #1 */}
                <div className="left-rail">
                    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <div className="hub-badge" title="Added Friend Hub">👥</div>
                        <div className="friend-list-box">
                            {DEMO_FRIENDS.map((friend) => (
                                <button
                                    key={friend.id}
                                    type="button"
                                    className="avatar-circle"
                                    style={{ borderColor: friend.role === 'trusted' ? 'var(--accent-lavender)' : 'var(--border-dim)' }}
                                    onClick={() => setSelectedProfile(friend)}
                                    title={`@${friend.username}`}
                                >
                                    {friend.username.slice(0, 2).toUpperCase()}
                                    <span className="status-dot" style={{ background: friend.statusColor }} />
                                </button>
                            ))}
                        </div>
                    </div>
                    {/* Bottom of Left Rail: Settings + Your Mini PFP + Role Pill */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.8rem' }}>
                        <button
                            type="button"
                            className="switch-mode-btn"
                            style={{ padding: '0.3rem 0.5rem', fontSize: '0.65rem' }}
                            onClick={() => setSelectedProfile(user)}
                            title="Settings & Profile"
                        >
                            ⚙️
                        </button>
                        <button
                            type="button"
                            className="avatar-circle"
                            onClick={() => setSelectedProfile(user)}
                            title="Click to open your profile"
                        >
                            {userInitials}
                            <span className="status-dot" style={{ background: 'var(--status-online)' }} />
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
                                    className="retro-input"
                                    style={{ width: '220px', padding: '0.35rem 0.6rem', fontSize: '0.75rem' }}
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
                                        <span className="role-pill" style={{ borderColor: 'var(--border-dim)', color: 'var(--text-muted)' }}>
                                            offline
                                        </span>
                                    </div>
                                    <div className="room-card-body">
                                        <div className="room-icon-overlap">R1</div>
                                        <div style={{ fontSize: '0.78rem' }}>
                                            <div style={{ fontWeight: 700 }}>Chill Corner</div>
                                            <div style={{ color: 'var(--text-muted)' }}>0/2 active</div>
                                        </div>
                                    </div>
                                </div>
                                {/* Room Card 2 (Neko Access) */}
                                <div className="room-card" style={{ borderColor: canUseNeko ? 'var(--accent-lavender)' : 'var(--border-dim)' }}>
                                    <div className="room-banner">
                                        <span className="role-pill" style={{ borderColor: 'transparent', color: 'var(--accent-warm)' }}>
                                            {canUseNeko ? '✨ GIF Banner' : '🔒 Restricted'}
                                        </span>
                                        <span className="role-pill" style={{ borderColor: 'var(--status-online)', color: 'var(--status-online)' }}>
                                            ● online
                                        </span>
                                    </div>
                                    <div className="room-card-body">
                                        <div className="room-icon-overlap">🦊</div>
                                        <div style={{ fontSize: '0.78rem' }}>
                                            <div style={{ fontWeight: 700, color: 'var(--accent-lavender)' }}>
                                                Late Night Lounge (Neko Access)
                                            </div>
                                            <div style={{ color: 'var(--text-muted)' }}>
                                                {canUseNeko ? 'Virtual Browser Unlocked' : 'Trusted & Admin only'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        {/* Bottom Right: Create Room Button (Limited to 2 rooms) */}
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                paddingTop: '0.75rem',
                                marginTop: '1rem',
                                borderTop: '1px solid var(--border-dim)',
                                fontSize: '0.75rem',
                            }}
                        >
                            <span style={{ color: 'var(--text-muted)' }}>limit: max 2 rooms</span>
                            <button type="button" className="switch-mode-btn" style={{ borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' }}>
                                Create Room
                            </button>
                        </div>
                    </div>
                    {/* Bottom Security Audit Log Bar (Admin Only!) */}
                    {user.role === 'admin' && (
                        <div className="audit-bar">
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
                                <span className="hub-badge">[security_audit_log]</span>
                                <span style={{ color: 'var(--text-muted)' }}>admin only</span>
                            </div>
                            <div
                                style={{
                                    background: 'var(--bg-crust)',
                                    border: '1px solid var(--border-dim)',
                                    borderRadius: '8px',
                                    padding: '0.45rem 0.75rem',
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: '1rem',
                                    color: 'var(--text-muted)',
                                }}
                            >
                                {attempts.length === 0 ? (
                                    <span>No login attempts recorded yet.</span>
                                ) : (
                                    attempts.map((a) => (
                                        <span key={a.id}>
                                            <b style={{ color: a.success ? 'var(--status-online)' : 'var(--status-error)' }}>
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
            {/* Profile Popover Modal (Shows when your PFP or a friend's PFP is clicked!) */}
            <ProfileModal
                profileUser={selectedProfile}
                isSelf={selectedProfile?.id === user.id}
                onClose={() => setSelectedProfile(null)}
                onLogout={handleLogout}
            />
        </div>
    );
}