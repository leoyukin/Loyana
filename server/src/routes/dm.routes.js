import { Router } from "express";
import * as dmController from '../controllers/dm.controller.js';
import { requireAuth } from "../middleware/auth.middleware.js";
import { uploadChatImageMedia } from "../middleware/upload.middleware.js";

const router = Router();

router.use(requireAuth);
router.get('/unread', dmController.getUnread);
router.get('/:friendId', dmController.listMessages);
router.patch('/:friendId/read', dmController.markRead);
router.post('/:friendId/images', uploadChatImageMedia, dmController.sendDmImage);

export default router;