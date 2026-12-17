import { useState } from 'react';
import { updateProfile } from '../api/profile.js';
import TiltCard from './TiltCard.jsx';
async function cropImageFile(file, zoom, posX, posY, outW, outH) {
    if (file.type === 'image/gif') return file;
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = outW;
            canvas.height = outH;
            const ctx = canvas.getContext('2d');
            const baseScale = Math.max(outW / img.width, outH / img.height);
            const drawW = img.width * baseScale * zoom;
            const drawH = img.height * baseScale * zoom;
            const dx = (outW - drawW) / 2 + (posX / 100) * (drawW - outW);
            const dy = (outH - drawH) / 2 + (posY / 100) * (drawH - outH);
            ctx.drawImage(img, dx, dy, drawW, drawH);
            canvas.toBlob((blob) => {
                resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.png'), { type: 'image/png' }));
            }, 'image/png');
        };
        img.src = URL.createObjectURL(file);
    });
}
export default function ProfileModal({ profileUser, canEdit, initialEdit = false, onClose, onLogout, onProfileSaved }) {
    const [isEditing, setIsEditing] = useState(Boolean(initialEdit));
    const [displayName, setDisplayName] = useState(profileUser?.displayName || profileUser?.username || '');
    const [bio, setBio] = useState(profileUser?.bio || '');
    const [avatarFile, setAvatarFile] = useState(null);
    const [bannerFile, setBannerFile] = useState(null);
    const [avatarPreview, setAvatarPreview] = useState(null);
    const [bannerPreview, setBannerPreview] = useState(null);
    const [avatarZoom, setAvatarZoom] = useState(1);
    const [avatarPosX, setAvatarPosX] = useState(0);
    const [avatarPosY, setAvatarPosY] = useState(0);
    const [bannerZoom, setBannerZoom] = useState(1);
    const [bannerPosX, setBannerPosX] = useState(0);
    const [bannerPosY, setBannerPosY] = useState(0);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    if (!profileUser) return null;
    const initials = profileUser.username.slice(0, 2).toUpperCase();
    const canUseGif = profileUser.role === 'admin' || profileUser.role === 'trusted';
    const activeAvatarUrl = avatarPreview || profileUser.avatarUrl;
    const activeBannerUrl = bannerPreview || profileUser.bannerUrl;
    function handleStartEdit() {
        setDisplayName(profileUser.displayName || profileUser.username || '');
        setBio(profileUser.bio || '');
        setAvatarFile(null);
        setBannerFile(null);
        setAvatarPreview(null);
        setBannerPreview(null);
        setAvatarZoom(1);
        setAvatarPosY(0);
        setBannerZoom(1);
        setBannerPosY(0);
        setAvatarPosX(0);
        setBannerPosX(0);
        setError('');
        setIsEditing(true);
    }
    function handleAvatarChange(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        setAvatarFile(file);
        setAvatarPreview(URL.createObjectURL(file));
        setAvatarZoom(1);
        setAvatarPosY(0);
        setAvatarPosX(0);
    }
    function handleBannerChange(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        setBannerFile(file);
        setBannerPreview(URL.createObjectURL(file));
        setBannerZoom(1);
        setBannerPosY(0);
        setBannerPosX(0);
    }
    async function handleSave() {
        setError('');
        setSaving(true);
        try {
            const formData = new FormData();
            formData.append('displayName', displayName);
            formData.append('bio', bio);
            if (avatarFile) {
                const finalAvatar = await cropImageFile(avatarFile, avatarZoom, avatarPosX, avatarPosY, 256, 256);
                formData.append('avatar', finalAvatar);
            }
            if (bannerFile) {
                const finalBanner = await cropImageFile(bannerFile, bannerZoom, bannerPosX, bannerPosY, 640, 220);
                formData.append('banner', finalBanner);
            }
            const data = await updateProfile(formData);
            onProfileSaved(data.profile);
            setIsEditing(false);
            setAvatarPreview(null);
            setBannerPreview(null);
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }
    return (
        <div className="modal-backdrop" onClick={onClose}>
            <TiltCard
                wrapperClassName="tilt-modal-wrap"
                className="profile-popover"
                maxDeg={5.5}
                disabled={canEdit || isEditing}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-banner">
                    {activeBannerUrl && (
                        <img
                            src={activeBannerUrl}
                            alt=""
                            className="modal-banner-img"
                            style={
                                bannerPreview
                                    ? {
                                        objectPosition: `${50 - bannerPosX}% ${50 - bannerPosY}%`,
                                        transformOrigin: `${50 - bannerPosX}% ${50 - bannerPosY}%`,
                                        transform: `scale(${bannerZoom})`,
                                    }
                                    : undefined
                            }
                        />
                    )}
                    <div className="modal-banner-top">
                        {isEditing && (
                            <label className="role-pill clickable">
                                + banner {canUseGif ? '(png/jpg/gif)' : '(png/jpg)'}
                                <input type="file" accept="image/*" onChange={handleBannerChange} hidden />
                            </label>
                        )}
                    </div>
                    <div className="modal-banner-bottom">
                        <span className="role-pill">{profileUser.role}</span>
                    </div>
                </div>
                <div className="modal-body">
                    <div className="modal-identity-row">
                        <label
                            className={`room-icon-overlap modal-avatar ${isEditing ? 'clickable' : ''}`}
                            title={isEditing ? 'Click to choose new PFP' : undefined}
                        >
                            {activeAvatarUrl ? (
                                <img
                                    src={activeAvatarUrl}
                                    alt=""
                                    className="avatar-img"
                                    style={
                                        avatarPreview
                                            ? {
                                                objectPosition: `${50 - avatarPosX}% ${50 - avatarPosY}%`,
                                                transformOrigin: `${50 - avatarPosX}% ${50 - avatarPosY}%`,
                                                transform: `scale(${avatarZoom})`,
                                            }
                                            : undefined
                                    }
                                />
                            ) : (
                                initials
                            )}
                            {isEditing && <input type="file" accept="image/*" onChange={handleAvatarChange} hidden />}
                        </label>
                        <div className="modal-name-box">
                            {isEditing ? (
                                <input
                                    type="text"
                                    className="retro-input"
                                    value={displayName}
                                    onChange={(e) => setDisplayName(e.target.value)}
                                    placeholder="Display Name"
                                />
                            ) : (
                                <div><b>{profileUser.displayName || profileUser.username}</b></div>
                            )}
                            <div className="server-telemetry modal-username">@{profileUser.username}</div>
                        </div>
                    </div>
                    {isEditing && avatarPreview && avatarFile?.type !== 'image/gif' && (
                        <div className="adjust-box">
                            <div className="adjust-header">
                                <span className="adjust-mod">pfp framing</span>
                                <button
                                    type="button"
                                    className="adjust-reset-btn"
                                    onClick={() => {
                                        setAvatarZoom(1);
                                        setAvatarPosX(0);
                                        setAvatarPosY(0);
                                    }}
                                >
                                    reset
                                </button>
                            </div>
                            <div className="adjust-sliders">
                                <label className="adjust-row">
                                    <span className="adjust-label">zoom</span>
                                    <input
                                        type="range"
                                        min="1"
                                        max="2"
                                        step="0.05"
                                        value={avatarZoom}
                                        onChange={(e) => setAvatarZoom(Number(e.target.value))}
                                    />
                                    <span className="adjust-val">{avatarZoom.toFixed(2)}x</span>
                                </label>
                                <label className="adjust-row">
                                    <span className="adjust-label">pan x</span>
                                    <input
                                        type="range"
                                        min="-50"
                                        max="50"
                                        step="1"
                                        value={avatarPosX}
                                        onChange={(e) => setAvatarPosX(Number(e.target.value))}
                                    />
                                    <span className="adjust-val">{avatarPosX > 0 ? `+${avatarPosX}` : avatarPosX}</span>
                                </label>
                                <label className="adjust-row">
                                    <span className="adjust-label">pan y</span>
                                    <input
                                        type="range"
                                        min="-50"
                                        max="50"
                                        step="1"
                                        value={avatarPosY}
                                        onChange={(e) => setAvatarPosY(Number(e.target.value))}
                                    />
                                    <span className="adjust-val">{avatarPosY > 0 ? `+${avatarPosY}` : avatarPosY}</span>
                                </label>
                            </div>
                        </div>
                    )}
                    {isEditing && bannerPreview && bannerFile?.type !== 'image/gif' && (
                        <div className="adjust-box">
                            <div className="adjust-header">
                                <span className="adjust-mod">banner framing</span>
                                <button
                                    type="button"
                                    className="adjust-reset-btn"
                                    onClick={() => {
                                        setBannerZoom(1);
                                        setBannerPosX(0);
                                        setBannerPosY(0);
                                    }}
                                >
                                    reset
                                </button>
                            </div>
                            <div className="adjust-sliders">
                                <label className="adjust-row">
                                    <span className="adjust-label">zoom</span>
                                    <input
                                        type="range"
                                        min="1"
                                        max="2"
                                        step="0.05"
                                        value={bannerZoom}
                                        onChange={(e) => setBannerZoom(Number(e.target.value))}
                                    />
                                    <span className="adjust-val">{bannerZoom.toFixed(2)}x</span>
                                </label>
                                <label className="adjust-row">
                                    <span className="adjust-label">pan x</span>
                                    <input
                                        type="range"
                                        min="-50"
                                        max="50"
                                        step="1"
                                        value={bannerPosX}
                                        onChange={(e) => setBannerPosX(Number(e.target.value))}
                                    />
                                    <span className="adjust-val">{bannerPosX > 0 ? `+${bannerPosX}` : bannerPosX}</span>
                                </label>
                                <label className="adjust-row">
                                    <span className="adjust-label">pan y</span>
                                    <input
                                        type="range"
                                        min="-50"
                                        max="50"
                                        step="1"
                                        value={bannerPosY}
                                        onChange={(e) => setBannerPosY(Number(e.target.value))}
                                    />
                                    <span className="adjust-val">{bannerPosY > 0 ? `+${bannerPosY}` : bannerPosY}</span>
                                </label>
                            </div>
                        </div>
                    )}
                    {error && <div className="error-banner">[! ERROR]: {error}</div>}
                    <div className="modal-bio-card">
                        {isEditing ? (
                            <textarea
                                className="retro-input modal-bio-textarea"
                                rows={4}
                                maxLength={280}
                                value={bio}
                                onChange={(e) => setBio(e.target.value)}
                                placeholder="Write a short bio..."
                            />
                        ) : (
                            <p className="modal-bio-text">
                                {profileUser.bio || 'Cozy late-night Loyana lounge member'}
                            </p>
                        )}
                        <div className="modal-footer">
                            {!canEdit ? (
                                <span className="server-telemetry">click outside to close</span>
                            ) : isEditing ? (
                                <>
                                    <button
                                        type="button"
                                        className="switch-mode-btn"
                                        onClick={() => {
                                            setIsEditing(false);
                                            setAvatarPreview(null);
                                            setBannerPreview(null);
                                            setError('');
                                        }}
                                    >
                                        [cancel]
                                    </button>
                                    <button
                                        type="button"
                                        className="enter-btn"
                                        disabled={saving}
                                        onClick={handleSave}
                                    >
                                        {saving ? 'saving...' : '[save]'}
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button type="button" className="switch-mode-btn" onClick={handleStartEdit}>
                                        [edit profile]
                                    </button>
                                    <button type="button" onClick={onLogout} className="switch-mode-btn">
                                        [logout]
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </TiltCard>
        </div>
    );
}