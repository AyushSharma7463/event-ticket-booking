import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import authRouter from "./modules/auth/auth.routes.js";
import bookingsRouter from "./modules/bookings/bookings.routes.js";
import eventsRouter from "./modules/events/events.routes.js";

/**
 * Builds and configures the Express application without binding a network port,
 * allowing integration tests to invoke it directly via Supertest.
 */
export function createApp(): Express {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/bookings", bookingsRouter);
  app.use("/api/events", eventsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
