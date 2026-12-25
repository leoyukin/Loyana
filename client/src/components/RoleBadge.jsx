const ROLE_LABELS = {
    admin: 'Admin',
    trusted: 'Trusted',
    member: 'Member',
};

function RoleEmblem({ role, size = 11 }) {
    if (role === 'admin') {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M3 17.5L4.8 7.5l4.6 4.1L12 5.5l2.6 6.1 4.6-4.1L21 17.5H3z" />
                <rect x="4" y="19" width="16" height="2" rx="1" />
            </svg>
        );
    }
    if (role === 'trusted') {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z" />
            </svg>
        );
    }
    return (
        <svg width={size - 1} height={size - 1} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
            <circle cx="12" cy="12" r="7.5" />
            <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
        </svg>
    );
}

export default function RoleBadge({
    role = 'member',
    className = '',
    iconOnly = false,
    asButton = false,
    active = false,
    onClick,
    title,
    dataSfx,
}) {
    const normalized = role === 'admin' || role === 'trusted' ? role : 'member';
    const label = ROLE_LABELS[normalized];
    const classes = `role-badge role-badge-${normalized} ${iconOnly ? 'role-badge-icon-only' : ''} ${active ? 'role-badge-active' : ''} ${asButton ? 'clickable' : ''} ${className}`.trim();
    const badgeTitle = title || label;

    if (asButton) {
        return (
            <button
                type="button"
                className={classes}
                onClick={onClick}
                title={badgeTitle}
                data-tip={iconOnly ? badgeTitle : undefined}
                data-sfx={dataSfx}
            >
                <span className="role-badge-icon">
                    <RoleEmblem role={normalized} size={iconOnly ? 12 : 11} />
                </span>
                {!iconOnly && <span className="role-badge-label">{normalized}</span>}
            </button>
        );
    }

    return (
        <span
            className={classes}
            title={badgeTitle}
            data-tip={iconOnly ? badgeTitle : undefined}
            aria-label={label}
        >
            <span className="role-badge-icon">
                <RoleEmblem role={normalized} size={iconOnly ? 12 : 11} />
            </span>
            {!iconOnly && <span className="role-badge-label">{normalized}</span>}
        </span>
    );
}
