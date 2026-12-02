import * as ticketService from '../services/ticket.service.js';

export async function submitTicket(req, res) {
    try {
        const { subject, description } = req.body || {};
        const userId = req.user.id;
        const ticket = await ticketService.createTicket(userId, { subject, description });
        return res.status(201).json({ ticket })

    } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
    }
}

export async function listTickets(req, res) {
    try {
        const tickets = await ticketService.listAllTickets();
        res.status(200).json({ tickets });
    } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
    }

}

export async function changeTicketStatus(req, res) {
    try {
        const ticketId = Number(req.params.id);
        const status = req.body?.status;
        const ticket = await ticketService.updateTicketStatus(ticketId, status);
        return res.status(200).json({ ticket });
    } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
    }

}

export async function removeTicket(req, res) {
    try {
        const ticketId = Number(req.params.id);
        const result = await ticketService.deleteTicket(ticketId);
        res.status(200).json(result);
    } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
    }

}