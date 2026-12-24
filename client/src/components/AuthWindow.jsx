import { useState } from "react";
import { login, register, resetPassword } from "../api/auth.js";

export default function AuthWindow({ onAuthSuccess }) {
    // 3-mode state 

    const [mode, setMode] = useState('login');

    // Form fields

    const [email, setEmail] = useState('');
    const [username, setUsername] = useState('');
    const [inviteCode, setInviteCode] = useState('');
    const [resetCode, setResetCode] = useState('');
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
            let data;
            if (mode === 'register') {
                data = await register({ email, username, password, inviteCode });
            } else if (mode === 'reset') {
                data = await resetPassword({ email, code: resetCode, newPassword: password });
            } else {
                data = await login({ email, password });
            }
            onAuthSuccess(data.user);
        } catch (err) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    }

    const headerMode =
        mode === 'register'
            ? 'session_register'
            : mode === 'reset'
                ? 'password_reset'
                : 'session_login';

    const submitLabel = submitting
        ? 'Connecting...'
        : mode === 'register'
            ? 'Claim Invite'
            : mode === 'reset'
                ? 'Reset & Enter'
                : 'Enter Lounge';

    return (
        <div className="page-center">
            <div className="inner-window auth-window">
                <div className="auth-win-bar">
                    <div className="win-controls">─ □ ×</div>
                </div>
                <div className="window-header">
                    <div className="hub-badge">
                        [loyana // {headerMode}
                        <span className="wave-dot">.</span>
                        <span className="wave-dot">.</span>
                        <span className="wave-dot">.</span>]
                    </div>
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

                    {mode === 'register' && (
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

                    {mode === 'reset' && (
                        <div className="field-group">
                            <label className="field-label">Reset_code</label>
                            <input
                                type="text"
                                className="retro-input"
                                placeholder="RST-XXXXXX-XXXXXX"
                                value={resetCode}
                                onChange={(e) => setResetCode(e.target.value)}
                                required
                            />
                        </div>
                    )}

                    <div className="field-group">
                        <div className="auth-label-row">
                            <label className="field-label">
                                {mode === 'reset' ? 'New_password (min 8)' : 'Password'}
                            </label>
                            {mode === 'login' && (
                                <button
                                    type="button"
                                    className="auth-forgot-link"
                                    onClick={() => {
                                        setMode('reset');
                                        setError('');
                                    }}
                                >
                                    forgot password?
                                </button>
                            )}
                        </div>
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
                                setMode(mode === 'login' ? 'register' : 'login');
                                setError('');
                            }}
                        >
                            {mode === 'login' ? 'have an invite code?' : 'back to login'}
                        </button>
                        <button type="submit" className="enter-btn" disabled={submitting}>
                            ▷ {submitLabel}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
