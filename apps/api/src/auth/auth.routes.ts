import { Router } from "express";
import { AuthController } from "./auth.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authRateLimiter } from "../middleware/rateLimiter.js";

const router = Router();

// Public routes with brute-force rate limiting
router.post("/register", authRateLimiter, AuthController.register);
router.post("/login", authRateLimiter, AuthController.login);
router.post("/forgot-password", authRateLimiter, AuthController.forgotPassword);
router.post("/reset-password", authRateLimiter, AuthController.resetPassword);
router.get("/csrf-token", AuthController.csrfToken);

// Session management
router.post("/refresh", AuthController.refresh);
router.post("/logout", AuthController.logout);

// Protected user profile & credential routes
router.get("/me", authenticate, AuthController.me);
router.post("/change-password", authenticate, AuthController.changePassword);
router.post("/revoke-sessions", authenticate, AuthController.revokeSessions);

export default router;
