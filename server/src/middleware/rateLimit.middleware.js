import rateLimit from 'express-rate-limit';

export const loginRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15min
    max: 5, //5 strikes
    message: { error: 'Too many login attempts, please try again in 15 minutes' },
    standardHeaders: true,
    legacyHeaders: false,
});

const skipForAdmin = (req) => req.user?.role === 'admin';

export const roomBgLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 3,
    skip: skipForAdmin,
    message: { error: 'Room background is on cooldown (max 3 changes per 15 minutes)' },
    standardHeaders: true,
    legacyHeaders: false
});

export const profileUpdateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    skip: skipForAdmin,
    message: { error: 'Profile is under cooldown (15mins)' },
    standardHeaders: true,
    legacyHeaders: false,
});

export const musicQueueLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 10,
    skip: skipForAdmin,
    message: { error: 'Music queue cooldown active max(max 10 tracks per 5 minutes)' },
    standardHeaders: true,
    legacyHeaders: false,
});

export const passwordResetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: { error: 'Too many password reset attempts, please try again in 15 minutes' },
    standardHeaders: true,
    legacyHeaders: false,
})