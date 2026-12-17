import db from '../db/index.js';

export async function createTicket(userId, { subject, description }) {
    const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
    const cleanDesc = typeof description === 'string' ? description.trim() : '';
    if (!cleanSubject || cleanSubject.length > 100) {
        const err = new Error('Subject must be 1-100 characters');
        err.status = 400;
        throw err;
    }
    if (!cleanDesc || cleanDesc.length > 1000) {
        const err = new Error('Description must be 1-1000 characters');
        err.status = 400;
        throw err;
    }
    const [{ id }] = await db('tickets').insert({
        user_id: userId,
        subject: cleanSubject,
        description: cleanDesc,
    }).returning('id');

    return db('tickets').where({ id }).first();
}

export async function listAllTickets() {
    const tickets = await db('tickets')
        .join('users', 'tickets.user_id', 'users.id')
        .orderBy('tickets.created_at', 'desc')
        .select(
            'tickets.id',
            'tickets.subject',
            'tickets.description',
            'tickets.status',
            'tickets.created_at as createdAt',
            'users.username'
        );
    return tickets;

}

export async function updateTicketStatus(ticketId, status) {
    if (!['open', 'closed'].includes(status)) {
        const err = new Error('Status must be open or closed');
        err.status = 400;
        throw err;
    }
    const existing = await db('tickets').where({ id: ticketId }).first();
    if (!existing) {
        const err = new Error('Ticket not found');
        err.status = 404;
        throw err;
    }
    await db('tickets').where({ id: ticketId }).update({ status });
    return {
        id: ticketId,
        status
    }

}

export async function deleteTicket(ticketId) {
    const existing = await db('tickets').where({ id: ticketId }).first();
    if (!existing) {
        const err = new Error('Ticket not found');
        err.status = 404;
        throw err;
    }
    await db('tickets').where({ id: ticketId }).del();
    return {
        deleted: true,
        id: ticketId
    }


}