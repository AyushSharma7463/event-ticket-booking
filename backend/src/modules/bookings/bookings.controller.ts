import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../middleware/errorHandler.js";
import { parseUuid } from "../../middleware/validate.js";
import { bookTickets, cancelBooking, listUserBookings } from "./bookings.service.js";

export const bookTicketsSchema = z.object({
  tickets: z.coerce.number().int().positive().safe(),
});

export async function bookTicketsHandler(req: Request, res: Response): Promise<void> {
  const input = bookTicketsSchema.safeParse(req.body);
  if (!input.success) throw new AppError("tickets must be a positive integer", 400);
  const userId = req.user?.userId;
  if (!userId) throw new AppError("Authentication required", 401);
  const eventId = parseUuid(req.params.id, "event ID");
  const booking = await bookTickets(userId, eventId, input.data.tickets);
  res.status(201).json({ booking });
}

export async function listMyBookingsHandler(req: Request, res: Response): Promise<void> {
  const userId = req.user?.userId;
  if (!userId) throw new AppError("Authentication required", 401);
  const bookings = await listUserBookings(userId);
  res.status(200).json({ bookings });
}

export async function cancelBookingHandler(req: Request, res: Response): Promise<void> {
  const userId = req.user?.userId;
  if (!userId) throw new AppError("Authentication required", 401);
  const bookingId = parseUuid(req.params.id, "booking ID");
  const booking = await cancelBooking(userId, bookingId);
  res.status(200).json({ booking });
}
