import bcrypt from 'bcrypt';
import db from '../db/index.js';

function sanitizeUser(user) {
    return {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        created_at: user.created_at,
    };
}

export async function registerUser({ email, username, password, inviteCode }) {
    // Checking the invite code
    const invite = await db('invite_codes').where({ code: inviteCode }).first();

    if (!invite) {
        const err = new Error('Invalid invite code');
        err.status = 400;
        throw err;
    }

    if (invite.used_by !== null) {
        const err = new Error('Invite code has already been used');
        err.status = 400;
        throw err;
    }

    if (new Date(invite.expires_at) < new Date()) {
        const err = new Error('Invite code has expired');
        err.status = 400;
        throw err;
    }

    // Checking the email || username = taken
    const existing = await db('users')
        .where({ email })
        .orWhere({ username })
        .first();

    if (existing) {
        const err = new Error('Email or username already in use');
        err.status = 409; // 409 = conflict btw
        throw err;
    }

    // Hashing the password
    const passwordHash = await bcrypt.hash(password, 10);

    // New user with role
    const [userId] = await db('users').insert({
        email,
        username,
        password_hash: passwordHash,
        role: invite.target_role,
    });

    // Defualt profile
    await db('profiles').insert({
        user_id: userId,
        display_name: username,
        bio: 'Loyana lounge member...',
    })

    // Mark the invite code = used(newUser)
    await db('invite_codes')
        .where({ id: invite.id })
        .update({ used_by: userId });

    const newUser = await db('users').where({ id: userId }).first();
    return sanitizeUser(newUser);

}

export async function loginUser({ email, password, ip }) {
    const user = await db('users').where({ email }).first();

    // Compare password stored hash if(user === exists)
    const isValid = user
        ? await bcrypt.compare(password, user.password_hash)
        : false;

    await db('login_attempts').insert({
        email_attempted: email,
        ip: ip || 'unknown',
        success: isValid,
    });

    if (!isValid) {
        const err = new Error('Invalid email or password');
        err.status = 401; // unauthorized
        throw err;
    }

    return sanitizeUser(user);

}

export async function getUserById(id) {
    const user = await db('users').where({ id }).first();
    return user ? sanitizeUser(user) : null;
}

export async function getLoginAttempts() {
    return db('login_attempts').orderBy('created_at', 'desc').limit(50)
}