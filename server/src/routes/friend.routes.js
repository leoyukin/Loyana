import { Router } from "express";
import * as friendController from '../controllers/friend.controller.js'
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();

router.use(requireAuth);

router.get('/', friendController.listFriends);
router.get('/requests', friendController.listRequests);
router.post('/request', friendController.sendRequest);
router.post('/requests/:id/accept', friendController.acceptRequest);
router.post('/requests/:id/reject', friendController.rejectRequest);

export default router;