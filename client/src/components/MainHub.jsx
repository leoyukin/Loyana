import { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { getLoginAttempts, logout } from '../api/auth.js';
import ProfileModal from './ProfileModal.jsx';
import CreateRoomModal from './CreateRoomModal.jsx';
import RoomSuite from './RoomSuite.jsx';
import LoadingDots from './LoadingDots.jsx';
import TicketModal from './TicketModal.jsx';
import AdminConsole from './AdminConsole.jsx';
import DirectMessagePane from './DirectMessagePane.jsx';
import RainOverlay from './RainOverlay.jsx';
import OnekoPet from './OnekoPet.jsx';
import { getProfile } from '../api/profile.js';
import { getUnreadDmCounts } from '../api/dms.js';
import { submitBugTicket } from '../api/tickets.js';
import usePresence from '../hooks/usePresence.js';
import {
    getFriends,
    getFriendRequests,
    sendFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
} from '../api/friends.js';
import {
    getRooms,
    getRoomInvites,
    acceptRoomInvite,
    rejectRoomInvite,
} from '../api/rooms.js';
import {
    UsersIcon,
    SettingsIcon,
    UserPlusIcon,
    BellIcon,
    BugIcon,
    StreakFlameIcon,
    MenuIcon,
    ChatIcon,
} from './Icons.jsx';
import TiltCard from './TiltCard.jsx';
import RoleBadge from './RoleBadge.jsx';
import {
    isSfxEnabled,
    setSfxEnabled as persistSfxEnabled,
    getSfxVolume,
    setSfxVolume as persistSfxVolume,
    playSfx,
} from '../utils/sfx.js';
import * as adminInput from '../api/admin.js'
const APP_VERSION = 'v1.2';
const DEFAULT_AVATAR_URL = '/default-avatar.svg';
const THEME_OPTIONS = [
    { id: 'y2k', label: 'Y2K', swatch: '#9da6f7' },
    { id: 'dark', label: 'NIGHT', swatch: '#282830' },
    { id: 'sakura', label: 'SAKURA', swatch: '#f2b8cb' },
    { id: 'sky-mist', label: 'SKY MIST', swatch: '#9bc0ef' },
    { id: 'white-shade', label: 'WHITE SHADE', swatch: '#eef1f7' },
    { id: 'midnight-ivy', label: 'MIDNIGHT IVY', swatch: '#7e94ee' },
];
const VALID_THEME_IDS = new Set(THEME_OPTIONS.map((t) => t.id));
const HUB_BG_OPTIONS = [
    { id: 'default', label: 'BG 1', url: '/hub-bg.jpg' },
    { id: 'bg2', label: 'BG 2', url: '/hub-bg2.jpg' },
];
const VALID_HUB_BG_IDS = new Set(HUB_BG_OPTIONS.map((b) => b.id));
const ONEKO_OPTIONS = [
    { id: 'off', label: 'OFF', swatch: 'transparent' },
    { id: 'white', label: 'WHITE', swatch: '#f4f4f6' },
    { id: 'maia', label: 'MAIA', swatch: '#e8a87c' },
    { id: 'dog', label: 'DOG', swatch: '#c9a67c' },
    { id: 'fox', label: 'FOX', swatch: '#e57c3a' },
    { id: 'eevee', label: 'EEVEE', swatch: '#c48b56' },
    { id: 'bunny', label: 'BUNNY', swatch: '#f0dfe6' },
    { id: 'ghost', label: 'GHOST', swatch: '#b9c6e8' },
    { id: 'kirby', label: 'KIRBY', swatch: '#9ad9ff' },
    { id: 'vaporwave', label: 'VAPOR', swatch: '#d97be8' },
];
const VALID_ONEKO_IDS = new Set(ONEKO_OPTIONS.map((o) => o.id));

export default function MainHub({ user, healthStatus, uptime, onLogout }) {
    const [myProfile, setMyProfile] = useState(user);
    const [friends, setFriends] = useState([]);
    const [requests, setRequests] = useState([]);
    const [rooms, setRooms] = useState([]);
    const [roomInvites, setRoomInvites] = useState([]);
    const [activeCounts, setActiveCounts] = useState({});
    const [roomActivities, setRoomActivities] = useState({});
    const [activeRoom, setActiveRoom] = useState(null);

    // Sidebar
    const [sidebarExpanded, setSidebarExpanded] = useState(() => window.innerWidth > 900);
    const [mobileRailOpen, setMobileRailOpen] = useState(false);
    // Palette state ('y2k' | 'dark' | 'sakura' | 'sky-mist' | 'white-shade' | 'midnight-ivy')
    const [palette, setPalette] = useState(() => {
        const saved = localStorage.getItem('loyana_palette');
        return VALID_THEME_IDS.has(saved) ? saved : 'y2k';
    });
    const [hubBg, setHubBg] = useState(() => {
        const saved = localStorage.getItem('loyana_hub_bg');
        return VALID_HUB_BG_IDS.has(saved) ? saved : 'default';
    });
    const [glassEnabled, setGlassEnabled] = useState(() => localStorage.getItem('loyana_glass') !== 'false');
    const [gradientEnabled, setGradientEnabled] = useState(() => localStorage.getItem('loyana_gradient') !== 'false');
    const [rainEnabled, setRainEnabled] = useState(() => localStorage.getItem('loyana_rain') === 'true');
    const [sfxEnabled, setSfxEnabled] = useState(isSfxEnabled);
    const [sfxVolume, setSfxVolume] = useState(getSfxVolume);
    const [onekoMode, setOnekoMode] = useState(() => {
        const saved = localStorage.getItem('loyana_oneko');
        return VALID_ONEKO_IDS.has(saved) ? saved : 'off';
    });


    const [showCreateRoom, setShowCreateRoom] = useState(false);
    const [showNotifications, setShowNotifications] = useState(false);
    const [showTicketModal, setShowTicketModal] = useState(false);
    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const [settingsAccordion, setSettingsAccordion] = useState(null);
    const [showAdminConsole, setShowAdminConsole] = useState(user.role === 'admin');
    const [selectedProfile, setSelectedProfile] = useState(null);
    const [canEditModal, setCanEditModal] = useState(false);


    const [attempts, setAttempts] = useState([]);
    const [adminOverview, setAdminOverview] = useState(null);
    const [adminInvites, setAdminInvites] = useState([]);
    const [adminUsers, setAdminUsers] = useState([]);
    const [deletedRooms, setDeletedRooms] = useState([]);
    const [tickets, setTickets] = useState([]);

    const [friendSearch, setFriendSearch] = useState('');
    const [activeDmFriend, setActiveDmFriend] = useState(null);
    const [unreadDms, setUnreadDms] = useState({});
    const [toast, setToast] = useState(null);
    const [socket, setSocket] = useState(null);
    const myStatus = usePresence();
    const toastTimerRef = useRef(null);
    const activeDmFriendRef = useRef(null);
    const activeRoomRef = useRef(null);
    const prevNotifCountRef = useRef(null);

    useEffect(() => {
        activeDmFriendRef.current = activeDmFriend;
    }, [activeDmFriend]);

    useEffect(() => {
        activeRoomRef.current = activeRoom;
    }, [activeRoom]);

    const showToast = useCallback((message, type = 'success') => {
        setToast({ message, type });
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    }, []);

    const refreshAdminData = useCallback(async () => {
        if (user.role !== 'admin') return;
        try {
            const [attemptsData,
                overviewData,
                invitesData,
                usersData,
                deletedData,
                ticketsData] = await Promise.all([
                    getLoginAttempts(),
                    adminInput.getAdminOverview(),
                    adminInput.getAdminInvites(),
                    adminInput.getAdminUsers(),
                    adminInput.getDeletedRooms(),
                    adminInput.getAdminTickets(),
                ]);
            setAttempts(attemptsData.attempts);
            setAdminOverview(overviewData);
            setAdminInvites(invitesData.invites);
            setAdminUsers(usersData.users);
            setDeletedRooms(deletedData.rooms);
            setTickets(ticketsData.tickets);

        } catch {
            //
        }

    }, [user.role])

    useEffect(() => {
        document.documentElement.dataset.theme = palette;
        localStorage.setItem('loyana_palette', palette);
    }, [palette]);

    useEffect(() => {
        document.documentElement.dataset.glass = glassEnabled ? 'on' : 'off';
        localStorage.setItem('loyana_glass', String(glassEnabled));
    }, [glassEnabled]);

    useEffect(() => {
        document.documentElement.dataset.gradient = gradientEnabled ? 'on' : 'off';
        localStorage.setItem('loyana_gradient', String(gradientEnabled));
    }, [gradientEnabled]);

    useEffect(() => {
        localStorage.setItem('loyana_rain', String(rainEnabled));
    }, [rainEnabled]);

    useEffect(() => {
        localStorage.setItem('loyana_oneko', onekoMode);
    }, [onekoMode]);

    async function refreshSocialData() {
        try {
            const [friendsData, requestsData, roomsData, invitesData, dmUnreadData] = await Promise.all([
                getFriends(),
                getFriendRequests(),
                getRooms(),
                getRoomInvites(),
                getUnreadDmCounts(),
            ]);
            setFriends(friendsData.friends);
            setRequests(requestsData.requests);
            setRooms(roomsData.rooms);
            setRoomInvites(invitesData.invites);
            setUnreadDms(dmUnreadData.counts || {});
            prevNotifCountRef.current =
                (requestsData.requests?.length || 0) + (invitesData.invites?.length || 0);
        } catch {
            // 
        }
    }

    useEffect(() => {
        let cancelled = false;
        function loadSocial() {
            Promise.all([getFriends(), getFriendRequests(), getRooms(), getRoomInvites(), getUnreadDmCounts()])
                .then(([friendsData, requestsData, roomsData, invitesData, dmUnreadData]) => {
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
                    setUnreadDms(dmUnreadData.counts || {});
                    const nextNotifTotal =
                        (requestsData.requests?.length || 0) + (invitesData.invites?.length || 0);
                    if (prevNotifCountRef.current !== null && nextNotifTotal > prevNotifCountRef.current) {
                        playSfx('notify');
                    }
                    prevNotifCountRef.current = nextNotifTotal;
                })
                .catch(() => { });
        }

        getProfile(user.username)
            .then((data) => {
                if (!cancelled) setMyProfile(data.profile);
            })
            .catch(() => { });

        if (user.role === 'admin') {
            Promise.all([getLoginAttempts(),
            adminInput.getAdminOverview(),
            adminInput.getAdminInvites(),
            adminInput.getAdminUsers(),
            adminInput.getDeletedRooms(),
            adminInput.getAdminTickets()])
                .then(([attemptsData,
                    overviewData,
                    invitesData,
                    usersData,
                    deletedData,
                    ticketsData]) => {
                    if (cancelled) return;
                    setAttempts(attemptsData.attempts);
                    setAdminOverview(overviewData);
                    setAdminInvites(invitesData.invites);
                    setAdminUsers(usersData.users);
                    setDeletedRooms(deletedData.rooms);
                    setTickets(ticketsData.tickets);
                })
                .catch(() => { });
        }

        loadSocial();
        const interval = setInterval(() => {
            if (!document.hidden) loadSocial();
        }, 15000);
        function handleTabVisible() {
            if (!document.hidden) loadSocial();
        }
        document.addEventListener('visibilitychange', handleTabVisible);
        const newSocket = io({ withCredentials: true });
        newSocket.on('connect', () => {
            if (!cancelled) setSocket(newSocket);
        });
        newSocket.on('rooms:counts', (counts) => {
            if (!cancelled) setActiveCounts(counts || {});
        });

        newSocket.on('rooms:activities', (activities) => {
            if (!cancelled) setRoomActivities(activities || {});
        });
        newSocket.on('dm:message', (msg) => {
            if (cancelled || !msg || msg.recipientId !== user.id || msg.senderId === user.id) return;
            const viewingNow = !activeRoomRef.current && activeDmFriendRef.current?.id === msg.senderId;
            if (!viewingNow) {
                setUnreadDms((prev) => ({
                    ...prev,
                    [msg.senderId]: (prev[msg.senderId] || 0) + 1,
                }));
                const preview = msg.content
                    ? msg.content.slice(0, 38)
                    : msg.stickerUrl
                        ? '[sticker]'
                        : '[image]';
                showToast(`DM from @${msg.username}: ${preview}`, 'success');
                playSfx('notify');
            }
        });
        newSocket.on('dm:thread_read', ({ friendId }) => {
            if (cancelled) return;
            setUnreadDms((prev) => {
                if (!prev[friendId]) return prev;
                const next = { ...prev };
                delete next[friendId];
                return next;
            });
        });

        return () => {
            cancelled = true;
            clearInterval(interval);
            document.removeEventListener('visibilitychange', handleTabVisible);
            newSocket.disconnect();
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, [user.id, user.username, user.role, showToast]);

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

    async function handleSubmitTicket({ subject, description }) {
        await submitBugTicket({ subject, description });
        if (user.role === 'admin') {
            await refreshAdminData();
        }
        showToast('Bug report submitted!', 'success');
    }


    const adminHandlers = {
        overview: adminOverview,
        invites: adminInvites,
        users: adminUsers,
        deletedRooms,
        tickets,
        onRefreshAdmin: () => {
            refreshAdminData()
        },
        onClearAttempts: async () => {
            try {
                const data = await adminInput.clearAdminLoginAttempts();
                setAttempts([]);
                showToast(`Cleared ${data.deletedCount ?? 0} security log${data.deletedCount === 1 ? '' : 's'}`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
            }
        },
        onCreateInvite: async (payload) => {
            try {
                const data = await adminInput.createAdminInvite(payload);
                await refreshAdminData();
                showToast(`Created ${data.invite.code}`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
            }
        },
        onRevokeInvite: async (inviteId) => {
            try {
                const data = await adminInput.revokeAdminInvite(inviteId);
                await refreshAdminData();
                showToast(`Revoked invite ${inviteId}`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
            }
        },
        onDeleteInvite: async (inviteId) => {
            try {
                const data = await adminInput.deleteAdminInvite(inviteId);
                await refreshAdminData();
                showToast(`Deleted invite ${inviteId}`, 'success');
                return data
            } catch (err) {
                showToast(err.message, 'error');
            }

        },
        onChangeRole: async (userId, nextRole) => {
            try {
                const data = await adminInput.changeAdminUserRole(userId, nextRole);
                await refreshAdminData();
                showToast(`Changed user ${userId} role to ${nextRole}`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
            }
        },
        onIssueResetCode: async (userId) => {
            try {
                const data = await adminInput.issueAdminResetCode(userId);
                showToast(`Issued 15m reset code for @${data.username}`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
                return null;
            }
        },
        onRestoreRoom: async (roomId) => {
            try {
                const data = await adminInput.restoreAdminRoom(roomId);
                await refreshAdminData();
                await refreshSocialData();
                showToast(`Restored "${data.name}"`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
            }
        },
        onPurgeRoom: async (roomId) => {
            try {
                const data = await adminInput.purgeAdminRooms(roomId);
                await refreshAdminData();
                showToast(`Purged room ${roomId}`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
            }
        },
        onForceStopNeko: async () => {
            try {
                const data = await adminInput.stopAdminNeko();
                await refreshAdminData();
                showToast(`Stopped Neko`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
            }
        },
        onToggleTicketStatus: async (ticketId, status) => {
            try {
                const data = await adminInput.updateAdminTicketStatus(ticketId, status);
                await refreshAdminData();
                showToast(`Updated ticket ${ticketId} & status ${status}`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
            }
        },
        onDeleteTicket: async (ticketId) => {
            try {
                const data = await adminInput.deleteAdminTickets(ticketId);
                await refreshAdminData();
                showToast(`Deleted ticket ${ticketId}`, 'success');
                return data;
            } catch (err) {
                showToast(err.message, 'error');
            }
        },
    };

    const totalNotifications = requests.length + roomInvites.length;

    function getStatus(profile) {
        if (!profile) return 'offline';
        if (profile.id === user.id) return myStatus;
        const live = friends.find((f) => f.id === profile.id);
        return live?.status || 'offline';
    }

    function enterRoom(room) {
        playSfx('join');
        setActiveRoom(room);
        window.history.replaceState(null, '', `?room=${room.id}`);
    }

    const handleRoomUpdated = useCallback((updatedFields) => {
        setActiveRoom((prev) =>
            prev && Number(prev.id) === Number(updatedFields.id)
                ? { ...prev, ...updatedFields }
                : prev
        );
        setRooms((prev) =>
            prev.map((r) =>
                Number(r.id) === Number(updatedFields.id)
                    ? { ...r, ...updatedFields }
                    : r
            )
        );
    }, []);

    function leaveRoom() {
        setActiveRoom(null);
        window.history.replaceState(null, '', window.location.pathname);
        refreshSocialData();
    }

    const myLiveStatus = getStatus(myProfile);
    const activeThemeOption = THEME_OPTIONS.find((t) => t.id === palette) || THEME_OPTIONS[0];
    const activeHubBgOption = HUB_BG_OPTIONS.find((b) => b.id === hubBg) || HUB_BG_OPTIONS[0];
    const activeOnekoOption = ONEKO_OPTIONS.find((o) => o.id === onekoMode) || ONEKO_OPTIONS[0];
    const showHubWallpaper = !activeRoom && glassEnabled;

    return (
        <div
            className={`hub-outer ${showHubWallpaper ? 'hub-with-wallpaper' : ''}`}
            style={showHubWallpaper ? { '--hub-bg-image': `url('${activeHubBgOption.url}')` } : undefined}
        >
            {showHubWallpaper && (
                <div
                    key={activeHubBgOption.id}
                    className="hub-bg-fade"
                    style={{ backgroundImage: `var(--hub-wallpaper-veil), url('${activeHubBgOption.url}')` }}
                    aria-hidden="true"
                />
            )}
            {!activeRoom && glassEnabled && rainEnabled && <RainOverlay theme={palette} />}
            {onekoMode !== 'off' && <OnekoPet variant={onekoMode} />}
            {/* Top TUI Status Bar */}
            {!activeRoom && (
                <header className="hub-topbar">
                    <div className="hub-topbar-left">
                        <button
                            type="button"
                            className={`icon-box-btn hub-mobile-btn ${mobileRailOpen ? 'icon-box-btn-active' : ''}`}
                            onClick={() => setMobileRailOpen((prev) => !prev)}
                            title="Toggle Sidebar Menu"
                        >
                            <MenuIcon size={16} />
                        </button>
                        <div className="top-pill top-pill-flush">
                            ● loyana /<span className="main_hub">/ main_hub</span>
                            <LoadingDots />
                        </div>
                        <span className="version-pill">{APP_VERSION}</span>
                        {user.role === 'admin' && (
                            <span className="server-telemetry hub-uptime-hide">
                                srv:{healthStatus === 'online' ? `up(${uptime}s)` : healthStatus}
                            </span>
                        )}
                    </div>

                    <div className="palette-switcher" role="group" aria-label="Quick Theme">
                        <button
                            type="button"
                            className={`palette-btn ${palette === 'y2k' ? 'palette-btn-active' : ''}`}
                            onClick={() => setPalette('y2k')}
                        >
                            Y2K
                        </button>
                        <button
                            type="button"
                            className={`palette-btn ${palette === 'dark' ? 'palette-btn-active' : ''}`}
                            onClick={() => setPalette('dark')}
                        >
                            NIGHT
                        </button>
                    </div>
                </header>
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
                    onRoomUpdated={handleRoomUpdated}
                    onOpenProfile={(member) => {
                        setCanEditModal(false);
                        setSelectedProfile(member);
                    }}
                    showToast={showToast}
                />
            ) : (
                <div className="hub-layout">
                    {mobileRailOpen && (
                        <div
                            className="hub-rail-backdrop"
                            onClick={() => setMobileRailOpen(false)}
                        />
                    )}
                    {/* Collapsible Left Sidebar */}
                    <aside
                        className={`left-rail ${sidebarExpanded ? 'rail-expanded' : 'rail-collapsed'} ${mobileRailOpen ? 'rail-mobile-open' : ''}`}
                    >
                        <div className="rail-top">
                            <button
                                type="button"
                                className="rail-toggle-btn"
                                onClick={() => setSidebarExpanded((prev) => !prev)}
                                title={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
                            >
                                <UsersIcon size={16} />
                                {(sidebarExpanded || mobileRailOpen) && <span>friends</span>}
                            </button>

                            <div className="friend-list-box">
                                {friends.length === 0 ? (
                                    <span className="friends-empty">
                                        {sidebarExpanded || mobileRailOpen ? 'no friends yet' : '...'}
                                    </span>
                                ) : (
                                    friends.map((friend) => {
                                        const fStatus = getStatus(friend);
                                        const unread = unreadDms[friend.id] || 0;
                                        const isDmOpen = activeDmFriend?.id === friend.id;
                                        return (
                                            <TiltCard
                                                key={friend.id}
                                                as="button"
                                                type="button"
                                                maxDeg={6}
                                                className={`friend-row-btn ${isDmOpen ? 'friend-row-active' : ''}`}
                                                onClick={() => {
                                                    setActiveDmFriend((prev) => (prev?.id === friend.id ? null : friend));
                                                    setUnreadDms((prev) => {
                                                        if (!prev[friend.id]) return prev;
                                                        const next = { ...prev };
                                                        delete next[friend.id];
                                                        return next;
                                                    });
                                                    setMobileRailOpen(false);
                                                }}
                                                title={`Message @${friend.username} (${fStatus})`}
                                            >
                                                <div className="avatar-circle friend-avatar">
                                                    <img
                                                        src={friend.avatarUrl || DEFAULT_AVATAR_URL}
                                                        alt=""
                                                        draggable="false"
                                                        className="avatar-img"
                                                    />
                                                    <span className={`status-dot dot-${fStatus}`} />
                                                    {unread > 0 && (
                                                        <span className="notif-badge friend-unread-badge">{unread}</span>
                                                    )}
                                                </div>
                                                {(sidebarExpanded || mobileRailOpen) && (
                                                    <>
                                                        <div className="friend-row-meta">
                                                            <span className="friend-row-name">@{friend.username}</span>
                                                            <span className="server-telemetry">{fStatus}</span>
                                                        </div>
                                                        <span className="friend-dm-icon">
                                                            <ChatIcon size={13} />
                                                        </span>
                                                    </>
                                                )}
                                            </TiltCard>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* Bottom Action Icons + Status-Ringed PFP + Admin Toggle */}
                        <div className="rail-bottom">
                            <div className="rail-action-row">
                                <button
                                    type="button"
                                    className={`icon-box-btn ${showSettingsModal ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => {
                                        setShowSettingsModal(true);
                                        setMobileRailOpen(false);
                                    }}
                                    title="Settings"
                                >
                                    <SettingsIcon size={16} />
                                </button>

                                <button
                                    type="button"
                                    className={`icon-box-btn ${showTicketModal ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => {
                                        setShowTicketModal(true);
                                        setMobileRailOpen(false);
                                    }}
                                    title="Report a Bug / Ticket"
                                >
                                    <BugIcon size={16} />
                                </button>

                                <button
                                    type="button"
                                    className={`icon-box-btn ${showNotifications ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => {
                                        refreshSocialData();
                                        setShowNotifications(true);
                                        setMobileRailOpen(false);
                                    }}
                                    title="Notifications"
                                >
                                    <BellIcon size={16} />
                                    {totalNotifications > 0 && (
                                        <span className="notif-badge">{totalNotifications}</span>
                                    )}
                                </button>
                            </div>

                            <div className="rail-identity">
                                <button
                                    type="button"
                                    className={`avatar-circle rail-self-pfp ring ring-${myLiveStatus}`}
                                    onClick={() => {
                                        setCanEditModal(false);
                                        setSelectedProfile(myProfile);
                                        setMobileRailOpen(false);
                                    }}
                                    title={`@${user.username} (${myLiveStatus})`}
                                >
                                    <img
                                        src={myProfile.avatarUrl || DEFAULT_AVATAR_URL}
                                        alt=""
                                        draggable="false"
                                        className="avatar-img"
                                    />
                                    <span className={`status-dot dot-${myLiveStatus}`} />
                                </button>

                                {user.role === 'admin' ? (
                                    <RoleBadge
                                        role="admin"
                                        asButton
                                        active={showAdminConsole}
                                        className="rail-role-btn"
                                        onClick={() => setShowAdminConsole((prev) => !prev)}
                                        title="Toggle Admin Console"
                                    />
                                ) : (
                                    <RoleBadge role={user.role} />
                                )}
                            </div>
                        </div>
                    </aside>

                    {/* Right Main Tiling Column */}
                    <div className="hub-main-col">
                        <div className="rooms-window">
                            <div className="window-header">
                                <span className="hub-badge">Rooms</span>
                                <form className="add-friend-form" onSubmit={handleAddFriend}>
                                    <input
                                        type="text"
                                        className="retro-input friend-search-input"
                                        placeholder="search to add friends..."
                                        value={friendSearch}
                                        onChange={(e) => setFriendSearch(e.target.value)}
                                    />
                                    <button
                                        type="submit"
                                        className="icon-box-btn"
                                        title="Send Friend Request"
                                    >
                                        <UserPlusIcon size={16} />
                                    </button>
                                </form>
                            </div>

                            {/* Room Cards Grid */}
                            <div className="rooms-body">
                                {rooms.length === 0 ? (
                                    <div className="rooms-empty-state">
                                        <strong>
                                            no rooms initialized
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
                                            const liveActivity = roomActivities[room.id] || null;
                                            return (
                                                <TiltCard
                                                    key={room.id}
                                                    className="room-card clickable"
                                                    maxDeg={7}
                                                    data-sfx="custom"
                                                    onClick={() => enterRoom(room)}
                                                >
                                                    <div className="room-banner">
                                                        <img
                                                            src={room.bannerUrl || '/default-banner.svg'}
                                                            alt=""
                                                            className="modal-banner-img"
                                                        />
                                                        <span
                                                            className={`role-pill-room ${isRoomActive ? 'role-pill-online' : 'role-pill-muted'}`}
                                                        >
                                                            {isRoomActive ? 'active' : 'offline'}
                                                        </span>
                                                    </div>

                                                    <div className="room-card-body">
                                                        <div className="room-card-pfp">
                                                            <img
                                                                src={room.avatarUrl || '/default-room-avatar.svg'}
                                                                alt=""
                                                                className="avatar-img"
                                                            />
                                                        </div>
                                                        <div className="room-card-slots">
                                                            <div className="room-slot-box room-title">
                                                                {room.name}
                                                            </div>
                                                            <div className="room-slot-box text-muted">
                                                                {activeCount}/2 active
                                                                {room.streakCount > 0 && (
                                                                    <span className="streak-pill" title={`${room.streakCount}-day message streak`}>
                                                                        · <StreakFlameIcon size={12} /> {room.streakCount}d
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {liveActivity && (
                                                                <div className="room-activity-line">
                                                                    <span className="room-activity-text">{liveActivity.label}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </TiltCard>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="rooms-footer">
                                <span className="server-telemetry">
                                    slots: {rooms.length}/{user.role === 'admin' ? '∞' : 2} rooms
                                </span>
                                <button
                                    type="button"
                                    disabled={user.role !== 'admin' && rooms.length >= 2}
                                    className="switch-mode-btn create-room-btn"
                                    onClick={() => setShowCreateRoom(true)}
                                >
                                    {user.role !== 'admin' && rooms.length >= 2 ? 'max 2 rooms' : 'Create room +'}
                                </button>
                            </div>
                        </div>

                        {/* Docked Admin System */}
                        {user.role === 'admin' && showAdminConsole && (
                            <AdminConsole
                                currentUser={user}
                                attempts={attempts}
                                {...adminHandlers}
                            />
                        )}
                    </div>

                    {/* Docked Direct Message Drawer / Column */}
                    {activeDmFriend && (() => {
                        const liveFriend = friends.find((f) => f.id === activeDmFriend.id) || activeDmFriend;
                        return (
                            <DirectMessagePane
                                user={user}
                                friend={liveFriend}
                                friendStatus={getStatus(liveFriend)}
                                socket={socket}
                                onClose={() => setActiveDmFriend(null)}
                                onOpenProfile={(target) => {
                                    setCanEditModal(false);
                                    setSelectedProfile(target);
                                }}
                                showToast={showToast}
                            />
                        );
                    })()}
                </div>
            )}

            {/* Notification Center Modal */}
            {showNotifications && (
                <div className="modal-backdrop" onClick={() => setShowNotifications(false)}>
                    <div className="notif-popover" onClick={(e) => e.stopPropagation()}>
                        <div className="notif-header">
                            <span className="hub-badge">// notifications</span>
                            <span className="server-telemetry">{totalNotifications} pending</span>
                        </div>
                        <div className="notif-list">
                            {totalNotifications === 0 ? (
                                <p className="notif-empty">no new notifications.</p>
                            ) : (
                                <>
                                    {requests.map((reqItem) => (
                                        <div key={`friend-${reqItem.requestId}`} className="notif-item">
                                            <div className="notif-user">
                                                <div className="notif-avatar">
                                                    <img
                                                        src={reqItem.avatarUrl || DEFAULT_AVATAR_URL}
                                                        alt=""
                                                        className="avatar-img"
                                                    />
                                                </div>
                                                <div>
                                                    <div className="room-title">{reqItem.displayName}</div>
                                                    <div className="server-telemetry">
                                                        friend req from @{reqItem.username}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="notif-actions">
                                                <button
                                                    type="button"
                                                    className="enter-btn notif-action-btn"
                                                    onClick={() =>
                                                        handleAcceptFriend(reqItem.requestId, reqItem.username)
                                                    }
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
                                                    <img
                                                        src={inv.roomAvatarUrl || '/default-room-avatar.svg'}
                                                        alt=""
                                                        className="avatar-img"
                                                    />
                                                </div>
                                                <div>
                                                    <div className="room-title">{inv.roomName}</div>
                                                    <div className="server-telemetry">
                                                        room invite from @{inv.inviterUsername}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="notif-actions">
                                                <button
                                                    type="button"
                                                    className="enter-btn notif-action-btn"
                                                    onClick={() =>
                                                        handleAcceptRoomInvite(inv.inviteId, inv.roomName)
                                                    }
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

            {/* Bug Report Ticket Modal */}
            <TicketModal
                isOpen={showTicketModal}
                onClose={() => setShowTicketModal(false)}
                onSubmitTicket={handleSubmitTicket}
            />

            {/* Create Room Modal */}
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

            {/* Toast Banner */}
            {toast && (
                <div className={`toast-banner ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>
                    {toast.type === 'error' ? '[!] ' : '[OK] '}
                    {toast.message}
                </div>
            )}

            {/* Settings Modal */}
            {showSettingsModal && (
                <div className="modal-backdrop" onClick={() => setShowSettingsModal(false)}>
                    <div className="tui-modal suite-settings-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="notif-header">
                            <span className="hub-badge">// settings</span>
                            <button
                                type="button"
                                className="icon-box-btn suite-close-btn"
                                onClick={() => setShowSettingsModal(false)}
                            >
                                ×
                            </button>
                        </div>
                        <div className="settings-account-card">
                            <div className="settings-account-left">
                                <div className="avatar-circle friend-avatar">
                                    <img
                                        src={myProfile.avatarUrl || DEFAULT_AVATAR_URL}
                                        alt=""
                                        className="avatar-img"
                                    />
                                </div>
                                <div className="settings-account-meta">
                                    <div className="room-title">{myProfile.displayName || user.username}</div>
                                    <div className="server-telemetry settings-account-sub">
                                        <span>@{user.username}</span>
                                        <RoleBadge role={user.role} />
                                    </div>
                                </div>
                            </div>
                            <div className="settings-account-actions">
                                <button
                                    type="button"
                                    className="tui-mini-btn"
                                    onClick={() => {
                                        setShowSettingsModal(false);
                                        setCanEditModal(true);
                                        setSelectedProfile(myProfile);
                                    }}
                                    title="Edit avatar, banner, display name & bio"
                                >
                                    [edit]
                                </button>
                                <button
                                    type="button"
                                    className="tui-mini-btn tui-danger"
                                    onClick={() => {
                                        setShowSettingsModal(false);
                                        handleLogout();
                                    }}
                                    title="End current session"
                                >
                                    [logout]
                                </button>
                            </div>
                        </div>
                        <div className="settings-theme-section">
                            <button
                                type="button"
                                className="settings-accordion-trigger"
                                onClick={() => setSettingsAccordion((prev) => (prev === 'theme' ? null : 'theme'))}
                                aria-expanded={settingsAccordion === 'theme'}
                            >
                                <span className="suite-section-title">// theme</span>
                                <span className="settings-accordion-current">
                                    <span className="theme-swatch" style={{ background: activeThemeOption.swatch }} />
                                    <span>{activeThemeOption.label}</span>
                                    <span className={`settings-accordion-chevron ${settingsAccordion === 'theme' ? 'open' : ''}`}>▾</span>
                                </span>
                            </button>
                            <div className={`settings-accordion-body ${settingsAccordion === 'theme' ? 'open' : ''}`}>
                                <div className="settings-accordion-inner">
                                    <div className="settings-theme-grid">
                                        {THEME_OPTIONS.map((t) => (
                                            <button
                                                key={t.id}
                                                type="button"
                                                className={`settings-theme-btn ${palette === t.id ? 'settings-theme-btn-active' : ''}`}
                                                onClick={() => setPalette(t.id)}
                                            >
                                                <span className="theme-swatch" style={{ background: t.swatch }} />
                                                <span>{t.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="settings-theme-section">
                            <button
                                type="button"
                                disabled={!glassEnabled}
                                className="settings-accordion-trigger"
                                onClick={() => setSettingsAccordion((prev) => (prev === 'wallpaper' ? null : 'wallpaper'))}
                                aria-expanded={glassEnabled && settingsAccordion === 'wallpaper'}
                                title={!glassEnabled ? 'Turn on glass effect to change wallpaper' : undefined}
                            >
                                <span className="suite-section-title">// hub wallpaper</span>
                                <span className="settings-accordion-current">
                                    {glassEnabled ? (
                                        <>
                                            <span
                                                className="theme-swatch"
                                                style={{ backgroundImage: `url('${activeHubBgOption.url}')`, backgroundSize: 'cover', backgroundPosition: 'center' }}
                                            />
                                            <span>{activeHubBgOption.label}</span>
                                            <span className={`settings-accordion-chevron ${settingsAccordion === 'wallpaper' ? 'open' : ''}`}>▾</span>
                                        </>
                                    ) : (
                                        <span className="role-pill">glass off</span>
                                    )}
                                </span>
                            </button>
                            <div className={`settings-accordion-body ${glassEnabled && settingsAccordion === 'wallpaper' ? 'open' : ''}`}>
                                <div className="settings-accordion-inner">
                                    <div className="settings-theme-grid">
                                        {HUB_BG_OPTIONS.map((bg) => (
                                            <button
                                                key={bg.id}
                                                type="button"
                                                disabled={!glassEnabled}
                                                className={`settings-theme-btn ${hubBg === bg.id ? 'settings-theme-btn-active' : ''}`}
                                                onClick={() => {
                                                    setHubBg(bg.id);
                                                    localStorage.setItem('loyana_hub_bg', bg.id);
                                                }}
                                            >
                                                <span
                                                    className="theme-swatch"
                                                    style={{ backgroundImage: `url('${bg.url}')`, backgroundSize: 'cover', backgroundPosition: 'center' }}
                                                />
                                                <span>{bg.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="settings-theme-section">
                            <button
                                type="button"
                                className="settings-accordion-trigger"
                                onClick={() => setSettingsAccordion((prev) => (prev === 'oneko' ? null : 'oneko'))}
                                aria-expanded={settingsAccordion === 'oneko'}
                            >
                                <span className="suite-section-title">// oneko</span>
                                <span className="settings-accordion-current">
                                    {activeOnekoOption.id !== 'off' && (
                                        <span className="theme-swatch" style={{ background: activeOnekoOption.swatch }} />
                                    )}
                                    <span>{activeOnekoOption.label}</span>
                                    <span className={`settings-accordion-chevron ${settingsAccordion === 'oneko' ? 'open' : ''}`}>▾</span>
                                </span>
                            </button>
                            <div className={`settings-accordion-body ${settingsAccordion === 'oneko' ? 'open' : ''}`}>
                                <div className="settings-accordion-inner">
                                    <div className="settings-theme-grid">
                                        {ONEKO_OPTIONS.map((pet) => (
                                            <button
                                                key={pet.id}
                                                type="button"
                                                className={`settings-theme-btn ${onekoMode === pet.id ? 'settings-theme-btn-active' : ''}`}
                                                onClick={() => setOnekoMode(pet.id)}
                                            >
                                                <span className="theme-swatch" style={{ background: pet.swatch }} />
                                                <span>{pet.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="settings-theme-section">
                            <span className="suite-section-title">// atmosphere</span>
                            <div className="settings-action-list">
                                <button
                                    type="button"
                                    data-sfx="custom"
                                    className={`switch-mode-btn settings-action-btn ${glassEnabled ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => {
                                        const next = !glassEnabled;
                                        setGlassEnabled(next);
                                        playSfx(next ? 'toggleOn' : 'toggleOff');
                                    }}
                                >
                                    <span>glass effect</span>
                                    <span className="role-pill">{glassEnabled ? 'on' : 'off'}</span>
                                </button>
                                <button
                                    type="button"
                                    data-sfx="custom"
                                    className={`switch-mode-btn settings-action-btn ${gradientEnabled ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => {
                                        const next = !gradientEnabled;
                                        setGradientEnabled(next);
                                        playSfx(next ? 'toggleOn' : 'toggleOff');
                                    }}
                                >
                                    <span>gradients</span>
                                    <span className="role-pill">{gradientEnabled ? 'on' : 'off'}</span>
                                </button>
                                <button
                                    type="button"
                                    data-sfx="custom"
                                    disabled={!glassEnabled}
                                    className={`switch-mode-btn settings-action-btn ${glassEnabled && rainEnabled ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => {
                                        const next = !rainEnabled;
                                        setRainEnabled(next);
                                        playSfx(next ? 'toggleOn' : 'toggleOff');
                                    }}
                                    title={!glassEnabled ? 'Turn on glass effect to enable rain' : undefined}
                                >
                                    <span>subtle rain</span>
                                    <span className="role-pill">
                                        {!glassEnabled ? 'glass off' : rainEnabled ? 'on' : 'off'}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    data-sfx="custom"
                                    className={`switch-mode-btn settings-action-btn ${sfxEnabled ? 'icon-box-btn-active' : ''}`}
                                    onClick={() => {
                                        const next = !sfxEnabled;
                                        setSfxEnabled(next);
                                        persistSfxEnabled(next);
                                        if (next) playSfx('toggleOn', { force: true });
                                    }}
                                >
                                    <span>ui sounds</span>
                                    <span className="role-pill">{sfxEnabled ? 'on' : 'off'}</span>
                                </button>
                                {sfxEnabled && (
                                    <label className="adjust-row settings-sfx-vol-row">
                                        <span className="adjust-label">sfx vol</span>
                                        <input
                                            type="range"
                                            min="0"
                                            max="1"
                                            step="0.05"
                                            value={sfxVolume}
                                            onChange={(e) => {
                                                const next = persistSfxVolume(Number(e.target.value));
                                                setSfxVolume(next);
                                            }}
                                            onPointerUp={() => playSfx('click')}
                                        />
                                        <span className="adjust-val">{Math.round(sfxVolume * 100)}%</span>
                                    </label>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Profile Popover Modal */}
            <ProfileModal
                key={selectedProfile ? `${selectedProfile.id}-${canEditModal}` : 'closed'}
                profileUser={selectedProfile}
                status={getStatus(selectedProfile)}
                canEdit={canEditModal}
                initialEdit={canEditModal}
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
