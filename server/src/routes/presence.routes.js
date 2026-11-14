import { Router } from "express";
import * as presenceController from '../controllers/presence.controller.js';
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();

router.use(requireAuth);

router.post('/heartbeat', presenceController.heartbeat);
router.post('/offline', presenceController.goOffline);

export default router;