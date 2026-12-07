import * as authService from '../services/auth.service.js';
import { clearPresence } from '../services/presence.service.js';

export async function register(req, res) {
    try {
        const { email, username, password, inviteCode } = req.body;

        if (!email || !username || !password || !inviteCode) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        const user = await authService.registerUser({
            email,
            username,
            password,
            inviteCode,
        });

        // Auto Log in by id session

        req.session.userId = user.id

        return res.status(201).json({ user });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}

export async function login(req, res) {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }
        const user = await authService.loginUser({
            email,
            password,
            ip: req.ip,
        });

        req.session.userId = user.id;

        return res.status(200).json({ user });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }

}

export async function logout(req, res) {
    clearPresence(req.session.userId);
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'failed to log out' });
        }
        res.clearCookie('connect.sid');
        return res.status(200).json({ message: 'Logged out' });
    });

}

export async function getMe(req, res) {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    const user = await authService.getUserById(req.session.userId);
    if (!user) {
        return res.status(401).json({ error: 'User not found' });
    }

    return res.status(200).json({ user: req.user });

}

export async function listLoginAttempts(req, res) {
    const attempts = await authService.getLoginAttempts();
    return res.status(200).json({ attempts });

}

export async function resetPassword(req, res) {
    try {
        const { email, code, newPassword } = req.body;
        if (!email || !code || !newPassword) {
            return res.status(400).json({ error: 'Email, reset code, and new password are required' });
        }
        const user = await authService.resetPasswordWithCode({ email, code, newPassword });
        req.session.userId = user.id;
        return res.status(200).json({ user });
    } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
    }
}