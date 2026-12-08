import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import db from '../src/db/index.js';
import { registerUser } from '../src/services/auth.service.js';
import { createRoom, deleteRoom, listUserRooms } from '../src/services/room.service.js';
import {
    createInviteCode,
    revokeInviteCode,
    updateUserRole,
    listDeletedRooms,
    restoreDeletedRoom,
} from '../src/services/admin.service.js';
import {
    createTicket,
    listAllTickets,
    updateTicketStatus,
    deleteTicket,
} from '../src/services/ticket.service.js';

afterAll(async () => {
    await db.destroy();
});

describe('Admin & Ticket Services', () => {
    let admin;

    beforeAll(async () => {
        await db.migrate.latest();
        await db.seed.run();
        admin = await db('users').where({ role: 'admin' }).first();
    });

    it('creates, lists, closes, and deletes a bug ticket', async () => {
        await expect(createTicket(admin.id, { subject: '', description: 'bug' })).rejects.toThrow();

        const created = await createTicket(admin.id, {
            subject: 'Broken mic',
            description: 'Muted stuck',
        });
        expect(created.status).toBe('open');

        const list = await listAllTickets();
        expect(list[0].username).toBe(admin.username);

        const updated = await updateTicketStatus(created.id, 'closed');
        expect(updated.status).toBe('closed');

        await deleteTicket(created.id);
        expect((await listAllTickets()).length).toBe(0);
    });

    it('enforces multi-use limits and revocation on invite codes', async () => {
        const inv = await createInviteCode(admin.id, { code: 'TEST-DUO', maxUses: 2 });

        await registerUser({
            email: 'u1@test.com',
            username: 'user_one',
            password: 'password123',
            inviteCode: inv.code,
        });
        await registerUser({
            email: 'u2@test.com',
            username: 'user_two',
            password: 'password123',
            inviteCode: inv.code,
        });

        await expect(
            registerUser({
                email: 'u3@test.com',
                username: 'user_three',
                password: 'password123',
                inviteCode: inv.code,
            })
        ).rejects.toThrow('usage limit');

        const rev = await createInviteCode(admin.id, { code: 'TEST-REV', maxUses: 5 });
        await revokeInviteCode(rev.id);

        await expect(
            registerUser({
                email: 'u4@test.com',
                username: 'user_four',
                password: 'password123',
                inviteCode: rev.code,
            })
        ).rejects.toThrow('revoked');
    });

    it('prevents an admin from changing their own role', async () => {
        await expect(updateUserRole(admin.id, admin.id, 'member')).rejects.toThrow();
    });

    it('soft-deletes a room and restores it within the 1-hour window', async () => {
        const room = await createRoom(admin.id, { name: 'Cozy Den' });

        await deleteRoom(admin.id, room.id);
        expect((await listUserRooms(admin.id)).length).toBe(0);
        expect((await listDeletedRooms()).length).toBe(1);

        await restoreDeletedRoom(room.id);
        expect((await listUserRooms(admin.id)).length).toBe(1);
    });

    it('lets admin create more than 2 rooms while keeping non-admin users capped at 2', async () => {
        await createRoom(admin.id, { name: 'Admin Room 2' });
        await createRoom(admin.id, { name: 'Admin Room 3' });
        expect((await listUserRooms(admin.id)).length).toBe(3);

        const member = await db('users').where({ role: 'member' }).first();
        await createRoom(member.id, { name: 'Member Room 1' });
        await createRoom(member.id, { name: 'Member Room 2' });
        await expect(createRoom(member.id, { name: 'Member Room 3' })).rejects.toThrow('Room limit reached');
    });
});

describe('Admin & Ticket HTTP Bouncers (Supertest)', () => {
    beforeAll(async () => {
        await db.migrate.latest();
        await db.seed.run();
    });

    it('blocks unauthenticated requests with 401', async () => {
        const overviewRes = await request(app).get('/api/admin/overview');
        expect(overviewRes.status).toBe(401);

        const ticketRes = await request(app).post('/api/tickets').send({
            subject: 'Anon bug',
            description: 'Should fail',
        });
        expect(ticketRes.status).toBe(401);
    });

    it('lets a member submit a ticket (201) but blocks them from /api/admin/* (403)', async () => {
        const memberAgent = request.agent(app);

        const regRes = await memberAgent.post('/api/auth/register').send({
            email: 'member@test.com',
            username: 'regular_member',
            password: 'password123',
            inviteCode: 'LOYANA-FRIEND-01',
        });
        expect(regRes.status).toBe(201);

        const submitRes = await memberAgent.post('/api/tickets').send({
            subject: 'Sidebar glitch',
            description: 'Collapses weird on mobile',
        });
        expect(submitRes.status).toBe(201);
        expect(submitRes.body.ticket.subject).toBe('Sidebar glitch');

        const adminOverview = await memberAgent.get('/api/admin/overview');
        expect(adminOverview.status).toBe(403);

        const adminTickets = await memberAgent.get('/api/admin/tickets');
        expect(adminTickets.status).toBe(403);
    });

    it('lets admin view overview, list tickets, close, and delete via HTTP', async () => {
        const adminAgent = request.agent(app);

        const loginRes = await adminAgent.post('/api/auth/login').send({
            email: process.env.ADMIN_EMAIL || 'admin@loyana.local',
            password: process.env.ADMIN_PASSWORD || 'changeme123',
        });
        expect(loginRes.status).toBe(200);

        const overviewRes = await adminAgent.get('/api/admin/overview');
        expect(overviewRes.status).toBe(200);
        expect(overviewRes.body.stats.totalUsers).toBeGreaterThanOrEqual(1);

        const listRes = await adminAgent.get('/api/admin/tickets');
        expect(listRes.status).toBe(200);
        expect(listRes.body.tickets.length).toBeGreaterThanOrEqual(1);

        const ticketId = listRes.body.tickets[0].id;

        const closeRes = await adminAgent
            .patch(`/api/admin/tickets/${ticketId}/status`)
            .send({ status: 'closed' });
        expect(closeRes.status).toBe(200);
        expect(closeRes.body.ticket.status).toBe('closed');

        const delRes = await adminAgent.delete(`/api/admin/tickets/${ticketId}`);
        expect(delRes.status).toBe(200);
        expect(delRes.body.deleted).toBe(true);

        // Non-admin blocked from clearing security logs, admin can clear all login attempts
        const memberAgent = request.agent(app);
        await memberAgent.post('/api/auth/login').send({
            email: 'member@test.com',
            password: 'password123',
        });
        const forbiddenClear = await memberAgent.delete('/api/admin/login-attempts');
        expect(forbiddenClear.status).toBe(403);

        const beforeClear = await adminAgent.get('/api/admin/login-attempts');
        expect(beforeClear.status).toBe(200);
        expect(beforeClear.body.attempts.length).toBeGreaterThanOrEqual(1);

        const clearRes = await adminAgent.delete('/api/admin/login-attempts');
        expect(clearRes.status).toBe(200);
        expect(clearRes.body.cleared).toBe(true);

        const afterClear = await adminAgent.get('/api/admin/login-attempts');
        expect(afterClear.status).toBe(200);
        expect(afterClear.body.attempts).toEqual([]);
    });
});
