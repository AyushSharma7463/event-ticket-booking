import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import {
  loginHandler,
  loginSchema,
  meHandler,
  registerHandler,
  registerSchema,
} from "./auth.controller.js";

const authRouter = Router();

authRouter.post("/register", validateBody(registerSchema), registerHandler);
authRouter.post("/login", validateBody(loginSchema), loginHandler);
authRouter.get("/me", authenticate, meHandler);

export default authRouter;
