import { Router } from "express";
import * as ticketController from '../controllers/ticket.controller.js'
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();

router.post('/', requireAuth, ticketController.submitTicket);

export default router;