import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../middleware/errorHandler.js";
import { parseUuid } from "../../middleware/validate.js";
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  getEventById,
  listEvents,
  updateEvent,
} from "./events.service.js";

const eventBaseFields = {
  eventCode: z
    .string()
    .trim()
    .min(1, "Event code is required")
    .max(50)
    .transform((code) => code.toUpperCase()),
  name: z.string().trim().min(1, "Event name is required").max(150),
  venue: z.string().trim().min(1, "Venue is required").max(150),
  category: z.string().trim().min(1, "Category is required").max(80),
  dateTime: z.coerce.date({ message: "Valid ISO dateTime is required" }),
  ticketPrice: z.coerce
    .number()
    .nonnegative("ticketPrice must be zero or greater")
    .finite(),
  totalSeats: z.coerce
    .number()
    .int("totalSeats must be an integer")
    .nonnegative("totalSeats must be zero or greater"),
};

export const createEventSchema = z.object(eventBaseFields);

export const updateEventSchema = z
  .object({
    eventCode: eventBaseFields.eventCode.optional(),
    name: eventBaseFields.name.optional(),
    venue: eventBaseFields.venue.optional(),
    category: eventBaseFields.category.optional(),
    dateTime: eventBaseFields.dateTime.optional(),
    ticketPrice: eventBaseFields.ticketPrice.optional(),
    totalSeats: eventBaseFields.totalSeats.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "At least one field must be provided for update",
  });

export const addSeatsSchema = z.object({
  seats: z.coerce
    .number()
    .int("seats must be an integer")
    .positive("seats must be greater than zero"),
});

const optionalText = z.string().trim().optional();
const optionalDate = z.coerce.date().optional();
const optionalPrice = z.coerce.number().finite().nonnegative().optional();

export const listEventsQuerySchema = z
  .object({
    category: optionalText,
    search: optionalText,
    startDate: optionalDate,
    endDate: optionalDate,
    minPrice: optionalPrice,
    maxPrice: optionalPrice,
    upcoming: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),
  })
  .refine(
    ({ startDate, endDate }) =>
      startDate === undefined || endDate === undefined || startDate <= endDate,
    { message: "startDate must be before or equal to endDate" },
  )
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
    { message: "minPrice must be less than or equal to maxPrice" },
  );

/**
 * Handles GET /api/events.
 */
export async function listEventsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const parsed = listEventsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new AppError("Invalid event filters", 400, parsed.error.issues);
  }
  const events = await listEvents(parsed.data);
  res.status(200).json({ events });
}

/**
 * Handles GET /api/events/:id.
 */
export async function getEventByIdHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const id = parseUuid(req.params.id, "event ID");
  const event = await getEventById(id);
  res.status(200).json({ event });
}

/**
 * Handles POST /api/events (Admin only).
 */
export async function createEventHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = req.body as z.infer<typeof createEventSchema>;
  const event = await createEvent(input);
  res.status(201).json({ event });
}

/**
 * Handles PATCH /api/events/:id (Admin only).
 */
export async function updateEventHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const id = parseUuid(req.params.id, "event ID");
  const input = req.body as z.infer<typeof updateEventSchema>;
  const event = await updateEvent(id, input);
  res.status(200).json({ event });
}

/**
 * Handles PATCH /api/events/:id/seats (Admin only).
 */
export async function addSeatsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const id = parseUuid(req.params.id, "event ID");
  const { seats } = req.body as z.infer<typeof addSeatsSchema>;
  const event = await addEventSeats(id, seats);
  res.status(200).json({ event });
}

/**
 * Handles DELETE /api/events/:id (Admin only).
 */
export async function deleteEventHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const id = parseUuid(req.params.id, "event ID");
  await deleteEvent(id);
  res.status(200).json({ message: "Event deleted successfully" });
}
