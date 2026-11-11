export default function ProfileModal({ profileUser, isSelf, onClose, onLogout }) {
    if (!profileUser) return null;

    const initials = profileUser.username.slice(0, 2).toUpperCase();
    const canUseGif = profileUser.role === 'admin' || profileUser.role === 'trusted';

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="profile-popover" onClick={(e) => e.stopPropagation()}>
                {/* Custom Banner from Sketch #2 */}
                <div
                    className="room-banner"
                    style={{ height: '128px', flexDirection: 'column', justifyContent: 'space-between' }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                        <span className="role-pill" style={{ borderColor: 'var(--border-dim)', color: 'var(--accent-warm)' }}>
                            {canUseGif ? 'GIF PFP/Banner Allowed' : 'Static Banner Only'}
                        </span>
                        <span
                            className="status-dot"
                            style={{ position: 'static', background: profileUser.statusColor || 'var(--status-online)' }}
                        />
                    </div>
                    <div style={{ alignSelf: 'flex-end' }}>
                        <span className="role-pill">{profileUser.role}</span>
                    </div>
                </div>
                {/* Overlapping PFP + Name / @username Box */}
                <div style={{ padding: '0 1.5rem 1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.75rem', marginBottom: '0.75rem' }}>
                        <div className="room-icon-overlap" style={{ width: '84px', height: '84px', marginTop: '-26px' }}>
                            {initials}
                        </div>
                        <div
                            style={{
                                flex: 1,
                                background: 'var(--bg-crust)',
                                border: '1px solid var(--border-dim)',
                                borderRadius: '8px',
                                padding: '0.35rem 0.6rem',
                                fontSize: '0.78rem',
                            }}
                        >
                            <div style={{ fontWeight: 700 }}>{profileUser.displayName || profileUser.username}</div>
                            <div style={{ color: 'var(--text-muted)' }}>@{profileUser.username}</div>
                        </div>
                    </div>
                    {/* Small Description Box from Sketch #2 */}
                    <div
                        style={{
                            background: 'var(--bg-crust)',
                            border: '1px solid var(--border-dim)',
                            borderRadius: '10px',
                            padding: '0.75rem',
                            fontSize: '0.78rem',
                        }}
                    >
                        <p style={{ marginBottom: '0.75rem', lineHeight: 1.4 }}>
                            {profileUser.bio || 'Cozy late-night Loyana lounge member '}
                        </p>
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                paddingTop: '0.25rem',
                                borderTop: '1px solid var(--border-dim)',
                            }}
                        >
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.6rem' }}>click outside to close</span>
                            {isSelf && (
                                <button
                                    type="button"
                                    onClick={onLogout}
                                    className="switch-mode-btn"
                                    style={{ borderColor: 'var(--status-error)', color: 'var(--status-error)', padding: '0.25rem 0.5rem' }}
                                >
                                    [logout]
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}