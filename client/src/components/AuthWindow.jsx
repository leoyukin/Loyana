import { useState } from "react";
import { login, register } from "../api/auth.js";

export default function AuthWindow({ onAuthSuccess }) {
    // Toggle for Login and register
    const [isRegister, setIsRegister] = useState(false);

    // Form field
    const [email, setEmail] = useState('');
    const [username, setUsername] = useState('');
    const [inviteCode, setInviteCode] = useState('');
    const [password, setPassword] = useState('');

    // UI states
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setSubmitting(true);

        try {
            const data = isRegister
                ? await register({ email, username, password, inviteCode })
                : await login({ email, password });

            onAuthSuccess(data.user);
        } catch (err) {
            setError(err.message);
        } finally {
            setSubmitting(false)
        }

    }

    return (
        <div className="page-center">

            <div className="top-pill">
                loyana // {isRegister ? 'session_register' : 'session_login'}
            </div>

            <div className="inner-window">

                <div className="window-header">
                    <div className="hub-badge">
                        [loyana_hub
                        <span className="wave-dot">.</span>
                        <span className="wave-dot">.</span>
                        <span className="wave-dot">.</span>]
                    </div>
                    <div className="win-controls">─ □ ×</div>
                </div>

                {error && <div className="error-banner">[! ERROR]: {error}</div>}
                <form onSubmit={handleSubmit}>
                    <div className="field-group">
                        <label className="field-label">Email_address</label>
                        <input
                            type="email"
                            className="retro-input"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    {isRegister && (
                        <>
                            <div className="field-group">
                                <label className="field-label">Username</label>
                                <input
                                    type="text"
                                    className="retro-input"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    required
                                />
                            </div>
                            <div className="field-group">
                                <label className="field-label">Invite_code</label>
                                <input
                                    type="text"
                                    className="retro-input"
                                    placeholder="LOYANA-TRUSTED-01"
                                    value={inviteCode}
                                    onChange={(e) => setInviteCode(e.target.value)}
                                    required
                                />
                            </div>
                        </>
                    )}
                    <div className="field-group">
                        <label className="field-label">Password</label>
                        <div className="password-row">
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                            <button
                                type="button"
                                className="show-hide-btn"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? 'hide' : 'show'}
                            </button>
                        </div>
                    </div>

                    <div className="auth-actions">
                        <button
                            type="button"
                            className="switch-mode-btn"
                            onClick={() => {
                                setIsRegister(!isRegister);
                                setError('');
                            }}
                        >
                            {isRegister ? 'already have an account?' : 'have an invite code?'}
                        </button>
                        <button type="submit" className="enter-btn" disabled={submitting}>
                            ▷ {submitting ? 'Connecting...' : isRegister ? 'Claim Invite' : 'Enter Lounge'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}