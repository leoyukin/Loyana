import { useState } from 'react';
import { createRoom } from '../api/rooms.js';
export default function CreateRoomModal({ user, isOpen, onClose, onRoomCreated }) {
    const [name, setName] = useState('');
    const [avatarFile, setAvatarFile] = useState(null);
    const [bannerFile, setBannerFile] = useState(null);
    const [avatarPreview, setAvatarPreview] = useState(null);
    const [bannerPreview, setBannerPreview] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    if (!isOpen) return null;
    const canUseGif = user.role === 'admin' || user.role === 'trusted';
    const roomInitials = (name.trim() || 'RM').slice(0, 2).toUpperCase();
    function handleAvatarChange(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        setAvatarFile(file);
        setAvatarPreview(URL.createObjectURL(file));
    }
    function handleBannerChange(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        setBannerFile(file);
        setBannerPreview(URL.createObjectURL(file));
    }
    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setSaving(true);
        try {
            const formData = new FormData();
            formData.append('name', name);
            if (avatarFile) formData.append('avatar', avatarFile);
            if (bannerFile) formData.append('banner', bannerFile);
            const data = await createRoom(formData);
            onRoomCreated(data.room);
            onClose();
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }
    return (
        <div className="modal-backdrop" onClick={onClose}>
            <form
                className="profile-popover create-room-popover"
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleSubmit}
            >
                {/* Clickable Room Banner */}
                <label className="modal-banner clickable" title="Click to change room banner">
                    {bannerPreview && (
                        <img src={bannerPreview} alt="" className="modal-banner-img" />
                    )}
                    <div className="modal-banner-top">
                        <span className="role-pill">
                            + banner {canUseGif ? '(png/jpg/gif)' : '(png/jpg)'}
                        </span>
                        <span className="role-pill role-pill-online">active</span>
                    </div>
                    <input type="file" accept="image/*" onChange={handleBannerChange} hidden />
                </label>
                <div className="modal-body">
                    <div className="modal-identity-row">
                        {/* Clickable Room Profile Circle */}
                        <label
                            className="room-icon-overlap modal-avatar clickable"
                            title="Click to change room icon"
                        >
                            {avatarPreview ? (
                                <img src={avatarPreview} alt="" className="avatar-img" />
                            ) : (
                                roomInitials
                            )}
                            <input type="file" accept="image/*" onChange={handleAvatarChange} hidden />
                        </label>
                        <div className="modal-name-box">
                            <input
                                type="text"
                                className="retro-input"
                                maxLength={20}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="custom room name (20 char)"
                                required
                            />
                            <div className="server-telemetry modal-username">1/2 active</div>
                        </div>
                    </div>
                    {error && <div className="error-banner">[! ERROR]: {error}</div>}
                    <div className="modal-footer">
                        <button type="button" className="switch-mode-btn" onClick={onClose}>
                            cancel
                        </button>
                        <button type="submit" className="enter-btn" disabled={saving}>
                            {saving ? 'creating...' : 'create room'}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}