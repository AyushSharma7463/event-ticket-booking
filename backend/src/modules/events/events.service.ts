import { prisma } from "../../config/prisma.js";
import { type Event, Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/errorHandler.js";

export interface SerializedEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: string;
  totalSeats: number;
  availableSeats: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number;
  totalSeats: number;
}

export interface UpdateEventInput {
  eventCode?: string | undefined;
  name?: string | undefined;
  venue?: string | undefined;
  category?: string | undefined;
  dateTime?: Date | undefined;
  ticketPrice?: number | undefined;
  totalSeats?: number | undefined;
}

export interface ListEventsFilter {
  category?: string | undefined;
  search?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  upcoming?: boolean | undefined;
}

export function serializeEvent(event: Event): SerializedEvent {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    dateTime: event.dateTime,
    ticketPrice: event.ticketPrice.toFixed(2),
    totalSeats: event.totalSeats,
    availableSeats: event.availableSeats,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

/**
 * Computes new totalSeats and availableSeats while preserving already-booked seats.
 */
export function calculateUpdatedSeatCounts(params: {
  currentTotalSeats: number;
  currentAvailableSeats: number;
  newTotalSeats: number;
}): { totalSeats: number; availableSeats: number } {
  const bookedSeats = params.currentTotalSeats - params.currentAvailableSeats;
  if (params.newTotalSeats < bookedSeats) {
    throw new AppError(
      `totalSeats cannot be less than already booked seats (${bookedSeats})`,
      400,
    );
  }

  return {
    totalSeats: params.newTotalSeats,
    availableSeats: params.newTotalSeats - bookedSeats,
  };
}

function isPrismaErrorCode(err: unknown, code: string): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === code
  );
}

function toDecimalPrice(price: number): Prisma.Decimal {
  return new Prisma.Decimal(price.toFixed(2));
}

/**
 * Creates a new event with availableSeats initialized to totalSeats.
 */
export async function createEvent(
  input: CreateEventInput,
): Promise<SerializedEvent> {
  try {
    const event = await prisma.event.create({
      data: {
        eventCode: input.eventCode,
        name: input.name,
        venue: input.venue,
        category: input.category,
        dateTime: input.dateTime,
        ticketPrice: toDecimalPrice(input.ticketPrice),
        totalSeats: input.totalSeats,
        availableSeats: input.totalSeats,
      },
    });
    return serializeEvent(event);
  } catch (err) {
    if (isPrismaErrorCode(err, "P2002")) {
      throw new AppError("An event with this eventCode already exists", 409);
    }
    throw err;
  }
}

/**
 * Lists events ordered by dateTime ascending, with optional category, search, and upcoming filters.
 */
export async function listEvents(
  filters: ListEventsFilter,
): Promise<SerializedEvent[]> {
  const where: Prisma.EventWhereInput = {};

  if (filters.category) {
    where.category = {
      equals: filters.category,
      mode: "insensitive",
    };
  }

  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { venue: { contains: filters.search, mode: "insensitive" } },
      { category: { contains: filters.search, mode: "insensitive" } },
      { eventCode: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const dateTime: Prisma.DateTimeFilter = {};
  if (filters.upcoming !== false) dateTime.gt = new Date();
  if (filters.startDate) dateTime.gte = filters.startDate;
  if (filters.endDate) dateTime.lte = filters.endDate;
  if (Object.keys(dateTime).length > 0) {
    where.dateTime = dateTime;
  }

  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    where.ticketPrice = {
      ...(filters.minPrice !== undefined
        ? { gte: toDecimalPrice(filters.minPrice) }
        : {}),
      ...(filters.maxPrice !== undefined
        ? { lte: toDecimalPrice(filters.maxPrice) }
        : {}),
    };
  }

  const events = await prisma.event.findMany({
    where,
    orderBy: { dateTime: "asc" },
  });

  return events.map(serializeEvent);
}

/**
 * Retrieves a single event by UUID.
 */
export async function getEventById(id: string): Promise<SerializedEvent> {
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    throw new AppError("Event not found", 404);
  }
  return serializeEvent(event);
}

/**
 * Updates an event, safely recalculating availableSeats when totalSeats changes.
 */
export async function updateEvent(
  id: string,
  input: UpdateEventInput,
): Promise<SerializedEvent> {
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.event.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError("Event not found", 404);
      }

      const data: Prisma.EventUpdateInput = {};
      if (input.eventCode !== undefined) data.eventCode = input.eventCode;
      if (input.name !== undefined) data.name = input.name;
      if (input.venue !== undefined) data.venue = input.venue;
      if (input.category !== undefined) data.category = input.category;
      if (input.dateTime !== undefined) data.dateTime = input.dateTime;
      if (input.ticketPrice !== undefined) {
        data.ticketPrice = toDecimalPrice(input.ticketPrice);
      }

      if (input.totalSeats !== undefined) {
        const seatCounts = calculateUpdatedSeatCounts({
          currentTotalSeats: existing.totalSeats,
          currentAvailableSeats: existing.availableSeats,
          newTotalSeats: input.totalSeats,
        });
        data.totalSeats = seatCounts.totalSeats;
        data.availableSeats = seatCounts.availableSeats;
      }

      return tx.event.update({
        where: { id },
        data,
      });
    });

    return serializeEvent(updated);
  } catch (err) {
    if (isPrismaErrorCode(err, "P2002")) {
      throw new AppError("An event with this eventCode already exists", 409);
    }
    throw err;
  }
}

/**
 * Atomically adds seats to both totalSeats and availableSeats for an event.
 */
export async function addEventSeats(
  id: string,
  seats: number,
): Promise<SerializedEvent> {
  try {
    const updated = await prisma.event.update({
      where: { id },
      data: {
        totalSeats: { increment: seats },
        availableSeats: { increment: seats },
      },
    });
    return serializeEvent(updated);
  } catch (err) {
    if (isPrismaErrorCode(err, "P2025")) {
      throw new AppError("Event not found", 404);
    }
    throw err;
  }
}

/**
 * Deletes an event only if it has no booking history.
 */
export async function deleteEvent(id: string): Promise<void> {
  const existing = await prisma.event.findUnique({
    where: { id },
    select: {
      id: true,
      _count: { select: { bookings: true } },
    },
  });

  if (!existing) {
    throw new AppError("Event not found", 404);
  }

  if (existing._count.bookings > 0) {
    throw new AppError("Cannot delete event with existing bookings", 409);
  }

  try {
    await prisma.event.delete({ where: { id } });
  } catch (err) {
    if (isPrismaErrorCode(err, "P2003")) {
      throw new AppError("Cannot delete event with existing bookings", 409);
    }
    if (isPrismaErrorCode(err, "P2025")) {
      throw new AppError("Event not found", 404);
    }
    throw err;
  }
}
