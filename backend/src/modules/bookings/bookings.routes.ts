import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { bookTicketsHandler, cancelBookingHandler, listMyBookingsHandler } from "./bookings.controller.js";

const bookingsRouter = Router();
bookingsRouter.use(authenticate);
bookingsRouter.get("/me", listMyBookingsHandler);
bookingsRouter.post("/:id/cancel", cancelBookingHandler);

export default bookingsRouter;
