import { Router } from "express";
import * as profileController from '../controllers/profile.controller.js';
import { requireAuth } from "../middleware/auth.middleware.js";
import { profileUpdateLimiter } from "../middleware/rateLimit.middleware.js";
import { uploadProfileMedia } from "../middleware/upload.middleware.js";

const router = Router();

router.get('/:username', requireAuth, profileController.getProfile);

router.patch(
    '/',
    requireAuth,
    profileUpdateLimiter,
    uploadProfileMedia,
    profileController.updateMyProfile
);

router.patch('/thought', requireAuth, profileController.updateMyThought);

export default router;
