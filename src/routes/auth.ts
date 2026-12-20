import { Router } from "express";
import { authController } from "../controllers/authController";
import { validate } from "../middleware/validate";
import { asyncHandler } from "../middleware/asyncHandler";
import { authLimiter } from "../middleware/security";
import { registerSchema, loginSchema, changePasswordSchema } from "../validators/schemas";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";

export const authRouter = Router();

authRouter.post("/register", authLimiter, validate(registerSchema), asyncHandler(authController.register));
authRouter.post("/login", authLimiter, validate(loginSchema), asyncHandler(authController.login));
authRouter.post("/bootstrap", authLimiter, asyncHandler(authController.bootstrap));
authRouter.post("/logout", requireAuth, asyncHandler(authController.logout));
authRouter.get("/me", requireAuth, asyncHandler(authController.me));
authRouter.patch("/profile", requireAuth, validate(z.object({ name: z.string().min(2).max(120) })), asyncHandler(authController.updateProfile));
authRouter.post("/password", requireAuth, validate(changePasswordSchema), asyncHandler(authController.changePassword));
