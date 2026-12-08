import { useState } from 'react';

export default function AdminConsole({
    currentUser,
    attempts = [],
    overview = null,
    invites = [],
    users = [],
    deletedRooms = [],
    tickets = [],
    onCreateInvite,
    onRevokeInvite,
    onDeleteInvite,
    onChangeRole,
    onIssueResetCode,
    onRestoreRoom,
    onPurgeRoom,
    onForceStopNeko,
    onToggleTicketStatus,
    onDeleteTicket,
    onRefreshAdmin,
    onClearAttempts,
}) {
    const [activeTab, setActiveTab] = useState('security');
    const [customCode, setCustomCode] = useState('');
    const [targetRole, setTargetRole] = useState('member');
    const [maxUses, setMaxUses] = useState('1');
    const [expiresInDays, setExpiresInDays] = useState('7');
    const [neverExpires, setNeverExpires] = useState(false);
    const [issuedReset, setIssuedReset] = useState(null);
    const [copiedReset, setCopiedReset] = useState(false);

    async function handleIssueReset(userId) {
        if (!onIssueResetCode) return;
        const data = await onIssueResetCode(userId);
        if (data?.code) {
            setIssuedReset(data);
            setCopiedReset(false);
        }
    }

    async function handleInviteForm(e) {
        e.preventDefault();
        if (!onCreateInvite) return;
        await onCreateInvite({
            code: customCode,
            targetRole,
            maxUses: maxUses === '' ? null : Number(maxUses),
            expiresInDays: Number(expiresInDays) || 7,
            neverExpires,
        });
        setCustomCode('');
    }

    const openTicketsCount = tickets.filter((t) => t.status === 'open').length;

    return (
        <section className="admin-dock">
            <div className="admin-tabbar">
                <div className="admin-tabs">
                    <button
                        type="button"
                        className={`admin-tab ${activeTab === 'security' ? 'admin-tab-active' : ''}`}
                        onClick={() => setActiveTab('security')}
                    >
                        security logs
                        <span className="admin-tab-count">{attempts.length}</span>
                    </button>
                    <button
                        type="button"
                        className={`admin-tab ${activeTab === 'console' ? 'admin-tab-active' : ''}`}
                        onClick={() => setActiveTab('console')}
                    >
                        admin console
                    </button>
                    <button
                        type="button"
                        className={`admin-tab ${activeTab === 'reports' ? 'admin-tab-active' : ''}`}
                        onClick={() => setActiveTab('reports')}
                    >
                        report logs
                        {openTicketsCount > 0 && (
                            <span className="admin-tab-count admin-tab-alert">{openTicketsCount}</span>
                        )}
                    </button>
                </div>

                <div className="admin-telemetry-strip">
                    {overview?.stats && (
                        <>
                            <span>users: {overview.stats.onlineUsers}/{overview.stats.totalUsers}</span>
                            <span>rooms: {overview.stats.activeRooms}</span>
                            <span>ram: {overview.stats.memoryMb}MB</span>
                        </>
                    )}
                    {onRefreshAdmin && (
                        <button
                            type="button"
                            className="tui-mini-btn"
                            onClick={onRefreshAdmin}
                            title="Refresh admin telemetry"
                        >
                            [sync]
                        </button>
                    )}
                </div>
            </div>

            <div className="admin-panel-body">
                {/* TAB 1: SECURITY LOGS */}
                {activeTab === 'security' && (
                    <div className="admin-log-table">
                        {attempts.length > 0 && onClearAttempts && (
                            <div className="admin-neko-bar">
                                <span className="server-telemetry">
                                    audit_buffer: {attempts.length} event{attempts.length === 1 ? '' : 's'}
                                </span>
                                <button
                                    type="button"
                                    className="tui-mini-btn tui-danger"
                                    onClick={onClearAttempts}
                                    title="Clear all recorded security login logs"
                                >
                                    [clear logs]
                                </button>
                            </div>
                        )}
                        {attempts.length === 0 ? (
                            <div className="admin-empty">no login attempts recorded yet.</div>
                        ) : (
                            attempts.map((a) => (
                                <div key={a.id} className="admin-log-row">
                                    <span className={a.success ? 'audit-ok' : 'audit-fail'}>
                                        {a.success ? '[OK]  ' : '[FAIL]'}
                                    </span>
                                    <span className="admin-log-main">{a.email_attempted}</span>
                                    <span className="text-muted">ip: {a.ip}</span>
                                    <span className="text-muted">#{a.id}</span>
                                </div>
                            ))
                        )}
                    </div>
                )}

                {/* TAB 2: ADMIN CONSOLE (INVITES, ROLES, NEKO, ROOM RECOVERY) */}
                {activeTab === 'console' && (
                    <div className="admin-console-grid">
                        {/* Invite Generator + Active Invites */}
                        <div className="admin-subpane">
                            <div className="admin-subpane-title">// invite_generator</div>
                            <form className="admin-invite-form" onSubmit={handleInviteForm}>
                                <input
                                    type="text"
                                    className="retro-input admin-input-sm"
                                    placeholder="custom code (blank = random)"
                                    value={customCode}
                                    onChange={(e) => setCustomCode(e.target.value)}
                                />
                                <div className="admin-form-row">
                                    <select
                                        className="retro-input admin-input-sm"
                                        value={targetRole}
                                        onChange={(e) => setTargetRole(e.target.value)}
                                    >
                                        <option value="member">role: member</option>
                                        <option value="trusted">role: trusted</option>
                                    </select>
                                    <input
                                        type="number"
                                        min="1"
                                        className="retro-input admin-input-sm"
                                        placeholder="max uses (blank = inf)"
                                        value={maxUses}
                                        onChange={(e) => setMaxUses(e.target.value)}
                                    />
                                    {!neverExpires && (
                                        <input
                                            type="number"
                                            min="1"
                                            max="365"
                                            className="retro-input admin-input-sm"
                                            placeholder="days"
                                            value={expiresInDays}
                                            onChange={(e) => setExpiresInDays(e.target.value)}
                                        />
                                    )}
                                </div>
                                <div className="admin-form-footer">
                                    <label className="admin-checkbox">
                                        <input
                                            type="checkbox"
                                            checked={neverExpires}
                                            onChange={(e) => setNeverExpires(e.target.checked)}
                                        />
                                        <span>permanent</span>
                                    </label>
                                    <button type="submit" className="enter-btn admin-btn-sm">
                                        [generate +]
                                    </button>
                                </div>
                            </form>

                            <div className="admin-scroll-list">
                                {invites.length === 0 ? (
                                    <div className="admin-empty">no invite codes loaded.</div>
                                ) : (
                                    invites.map((inv) => {
                                        const exhausted =
                                            inv.maxUses !== null && inv.useCount >= inv.maxUses;
                                        return (
                                            <div key={inv.id} className="admin-list-item">
                                                <div>
                                                    <div className="admin-code-text">
                                                        {inv.code}{' '}
                                                        <span className="role-pill">{inv.targetRole}</span>
                                                    </div>
                                                    <div className="server-telemetry">
                                                        uses: {inv.useCount}/{inv.maxUses ?? '∞'} ·{' '}
                                                        {inv.isRevoked
                                                            ? 'revoked'
                                                            : exhausted
                                                                ? 'used up'
                                                                : inv.neverExpires
                                                                    ? 'never expires'
                                                                    : `exp ${new Date(inv.expiresAt).toLocaleDateString()}`}
                                                    </div>
                                                </div>
                                                {!inv.isRevoked && !exhausted && onRevokeInvite && (
                                                    <button
                                                        type="button"
                                                        className="tui-mini-btn tui-danger"
                                                        onClick={() => onRevokeInvite(inv.id)}
                                                    >
                                                        [revoke]
                                                    </button>
                                                )}
                                                {(inv.isRevoked || exhausted) && onDeleteInvite && (
                                                    <button
                                                        type="button"
                                                        className="tui-mini-btn tui-danger"
                                                        onClick={() => onDeleteInvite(inv.id)}
                                                    >
                                                        [delete]
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* Users, Neko Lease & Soft-Deleted Rooms */}
                        <div className="admin-subpane">
                            <div className="admin-subpane-title">// users_&_runtime</div>

                            <div className="admin-neko-bar">
                                <span className="server-telemetry">
                                    neko_lease:{' '}
                                    {overview?.nekoLease ? (
                                        <b className="audit-ok">
                                            active in {overview.nekoLease.roomName} (@{overview.nekoLease.ownerUsername})
                                        </b>
                                    ) : (
                                        'idle'
                                    )}
                                </span>
                                {overview?.nekoLease && onForceStopNeko && (
                                    <button
                                        type="button"
                                        className="tui-mini-btn tui-danger"
                                        onClick={onForceStopNeko}
                                    >
                                        [force stop]
                                    </button>
                                )}
                            </div>

                            {issuedReset && (
                                <div className="admin-reset-banner">
                                    <span className="server-telemetry">
                                        reset_code (@{issuedReset.username} · 15m):{' '}
                                        <b className="admin-code-text">{issuedReset.code}</b>
                                    </span>
                                    <div className="notif-actions">
                                        <button
                                            type="button"
                                            className="tui-mini-btn"
                                            onClick={() => {
                                                navigator.clipboard.writeText(issuedReset.code);
                                                setCopiedReset(true);
                                            }}
                                        >
                                            [{copiedReset ? 'copied!' : 'copy'}]
                                        </button>
                                        <button
                                            type="button"
                                            className="tui-mini-btn tui-danger"
                                            onClick={() => setIssuedReset(null)}
                                        >
                                            [×]
                                        </button>
                                    </div>
                                </div>
                            )}

                            <div className="admin-scroll-list">
                                {users.map((u) => (
                                    <div key={u.id} className="admin-list-item">
                                        <div className="admin-user-cell">
                                            <span className={`inline-dot dot-${u.status || 'offline'}`} />
                                            <span>@{u.username}</span>
                                            <span className="role-pill">{u.role}</span>
                                        </div>
                                        {u.role !== 'admin' && u.id !== currentUser?.id && (
                                            <div className="notif-actions">
                                                {onChangeRole && (
                                                    <button
                                                        type="button"
                                                        className="tui-mini-btn"
                                                        onClick={() =>
                                                            onChangeRole(
                                                                u.id,
                                                                u.role === 'trusted' ? 'member' : 'trusted'
                                                            )
                                                        }
                                                    >
                                                        [{u.role === 'trusted' ? 'demote' : 'promote'}]
                                                    </button>
                                                )}
                                                {onIssueResetCode && (
                                                    <button
                                                        type="button"
                                                        className="tui-mini-btn"
                                                        onClick={() => handleIssueReset(u.id)}
                                                        title="Generate one-time 15-minute password reset code"
                                                    >
                                                        [reset pw]
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}

                                {deletedRooms.length > 0 && (
                                    <>
                                        <div className="admin-subpane-title admin-mt">// deleted_rooms (1h recovery)</div>
                                        {deletedRooms.map((r) => (
                                            <div key={r.id} className="admin-list-item">
                                                <div>
                                                    <div className="admin-code-text">{r.name}</div>
                                                    <div className="server-telemetry">by @{r.ownerUsername}</div>
                                                </div>
                                                <div className="notif-actions">
                                                    {onRestoreRoom && (
                                                        <button
                                                            type="button"
                                                            className="tui-mini-btn"
                                                            onClick={() => onRestoreRoom(r.id)}
                                                        >
                                                            [restore]
                                                        </button>
                                                    )}
                                                    {onPurgeRoom && (
                                                        <button
                                                            type="button"
                                                            className="tui-mini-btn tui-danger"
                                                            onClick={() => onPurgeRoom(r.id)}
                                                        >
                                                            [purge]
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB 3: REPORT LOGS (TICKET SYSTEM) */}
                {activeTab === 'reports' && (
                    <div className="admin-log-table">
                        {tickets.length === 0 ? (
                            <div className="admin-empty">no bug reports submitted yet.</div>
                        ) : (
                            tickets.map((t) => (
                                <div key={t.id} className="admin-ticket-row">
                                    <div className="admin-ticket-head">
                                        <div className="admin-user-cell">
                                            <span className={t.status === 'open' ? 'audit-fail' : 'audit-ok'}>
                                                [{t.status.toUpperCase()}]
                                            </span>
                                            <b>#{t.id} {t.subject}</b>
                                            <span className="server-telemetry">
                                                by @{t.username} · {new Date(t.createdAt).toLocaleString()}
                                            </span>
                                        </div>
                                        <div className="notif-actions">
                                            {onToggleTicketStatus && (
                                                <button
                                                    type="button"
                                                    className="tui-mini-btn"
                                                    onClick={() =>
                                                        onToggleTicketStatus(
                                                            t.id,
                                                            t.status === 'open' ? 'closed' : 'open'
                                                        )
                                                    }
                                                >
                                                    [{t.status === 'open' ? 'close' : 'reopen'}]
                                                </button>
                                            )}
                                            {onDeleteTicket && (
                                                <button
                                                    type="button"
                                                    className="tui-mini-btn tui-danger"
                                                    onClick={() => onDeleteTicket(t.id)}
                                                >
                                                    [delete]
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    <p className="admin-ticket-desc">{t.description}</p>
                                </div>
                            ))
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}
