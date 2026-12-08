import { Router } from "express";
import * as authController from '../controllers/auth.controller.js';
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { loginRateLimiter, passwordResetLimiter } from "../middleware/rateLimit.middleware.js";

const router = Router();

router.post('/register', authController.register);
router.post('/login', loginRateLimiter, authController.login);
router.post('/logout', authController.logout);
router.get('/me', requireAuth, authController.getMe);
router.get('/login-attempts', requireAuth, requireRole('admin'), authController.listLoginAttempts);
router.post('/reset-password', passwordResetLimiter, authController.resetPassword);

export default router;