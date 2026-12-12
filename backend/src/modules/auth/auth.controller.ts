import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../middleware/errorHandler.js";
import { getCurrentUser, loginUser, registerUser } from "./auth.service.js";

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().email("Valid email is required"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

/**
 * Handles POST /api/auth/register.
 */
export async function registerHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as z.infer<typeof registerSchema>;
  const result = await registerUser(input);
  res.status(201).json(result);
}

/**
 * Handles POST /api/auth/login.
 */
export async function loginHandler(req: Request, res: Response): Promise<void> {
  const input = req.body as z.infer<typeof loginSchema>;
  const result = await loginUser(input);
  res.status(200).json(result);
}

/**
 * Handles GET /api/auth/me.
 */
export async function meHandler(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError("Authentication required", 401);
  }

  const user = await getCurrentUser(req.user.userId);
  res.status(200).json({ user });
}
