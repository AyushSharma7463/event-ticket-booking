import { Router } from "express";
import { Role } from "../../generated/prisma/enums.js";
import { authenticate, authorize } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { bookTicketsHandler } from "../bookings/bookings.controller.js";
import {
  addSeatsHandler,
  addSeatsSchema,
  createEventHandler,
  createEventSchema,
  deleteEventHandler,
  getEventByIdHandler,
  listEventsHandler,
  updateEventHandler,
  updateEventSchema,
} from "./events.controller.js";

const eventsRouter = Router();

// Public browsing routes
eventsRouter.get("/search", listEventsHandler);
eventsRouter.get("/", listEventsHandler);
eventsRouter.post("/:id/book", authenticate, bookTicketsHandler);
eventsRouter.get("/:id", getEventByIdHandler);

// Admin-only event management routes
eventsRouter.post(
  "/",
  authenticate,
  authorize(Role.ADMIN),
  validateBody(createEventSchema),
  createEventHandler,
);
eventsRouter.put(
  "/:id",
  authenticate,
  authorize(Role.ADMIN),
  validateBody(updateEventSchema),
  updateEventHandler,
);
eventsRouter.patch(
  "/:id",
  authenticate,
  authorize(Role.ADMIN),
  validateBody(updateEventSchema),
  updateEventHandler,
);
eventsRouter.post(
  "/:id/add-seats",
  authenticate,
  authorize(Role.ADMIN),
  validateBody(addSeatsSchema),
  addSeatsHandler,
);
eventsRouter.patch(
  "/:id/seats",
  authenticate,
  authorize(Role.ADMIN),
  validateBody(addSeatsSchema),
  addSeatsHandler,
);
eventsRouter.delete(
  "/:id",
  authenticate,
  authorize(Role.ADMIN),
  deleteEventHandler,
);

export default eventsRouter;
