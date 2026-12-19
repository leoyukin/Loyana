import { Router } from "express";
import * as roomController from '../controllers/room.controller.js';
import { requireAuth } from "../middleware/auth.middleware.js";
import { uploadChatImageMedia, uploadMusicMedia, uploadProfileMedia, uploadRoomBgMedia, uploadStickerMedia, } from "../middleware/upload.middleware.js";
import { musicQueueLimiter, roomBgLimiter } from "../middleware/rateLimit.middleware.js";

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
router.patch('/:id/background', roomBgLimiter, uploadRoomBgMedia, roomController.updateBackground);
router.delete('/:id/background', roomController.resetBackground);
router.post('/:id/stream-key/reset', roomController.rotateStreamKey);
router.post('/:id/music/upload', musicQueueLimiter, uploadMusicMedia, roomController.uploadRoomMusic);
router.post('/:id/music/link', musicQueueLimiter, roomController.queueRoomMusicLink);
router.patch('/:id', uploadProfileMedia, roomController.editRoom);
router.post('/:id/transfer', roomController.transferRoomOwnership);

// Messages
router.get('/:id/messages', roomController.listMessages);
router.post('/:id/messages', roomController.sendMessage);
router.post('/:id/images', uploadChatImageMedia, roomController.sendImageMessages);

// Stickers
router.get('/stickers', roomController.listStickers);
router.post('/stickers', uploadStickerMedia, roomController.uploadStickers);
router.delete('/stickers/:id', roomController.removeSticker);

export default router;