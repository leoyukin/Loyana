import { Router } from "express";
import * as roomController from '../controllers/room.controller.js';
import { requireAuth } from "../middleware/auth.middleware.js";
import { uploadProfileMedia, uploadStickerMedia } from "../middleware/upload.middleware.js";

const router = Router();

router.use(requireAuth);

// Rooms
router.get('/', roomController.listRooms);
router.post('/', uploadProfileMedia, roomController.createNewRoom);
router.delete('/:id', roomController.removeRoom);
router.post('/:id/invite', roomController.inviteToRoom);
router.get('/invites', roomController.listRoomInvites);
router.post('/invites/:id/accept', roomController.acceptRoomInvite);
router.post('/invites/:id/reject', roomController.rejectRoomInvites);

// Messages
router.get('/:id/messages', roomController.listMessages);
router.post('/:id/messages', roomController.sendMessage);

// Stickers
router.get('/stickers', roomController.listStickers);
router.post('/stickers', uploadStickerMedia, roomController.uploadStickers);
router.delete('/stickers/:id', roomController.removeSticker);

export default router;