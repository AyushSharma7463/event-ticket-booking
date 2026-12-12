import { prisma } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { BookingStatus } from "../../generated/prisma/enums.js";
import { AppError } from "../../middleware/errorHandler.js";

const bookingInclude = { event: { select: { id: true, eventCode: true, name: true, venue: true, dateTime: true, ticketPrice: true } } } as const;

function serializeBooking<T extends { totalPrice: Prisma.Decimal }>(booking: T) {
  return { ...booking, totalPrice: booking.totalPrice.toFixed(2) };
}

export async function bookTickets(userId: string, eventId: string, tickets: number) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: eventId } });
    if (!event) throw new AppError("Event not found", 404);
    const now = new Date();
    if (event.dateTime <= now) throw new AppError("Event has already started", 400);

    // Conditional decrement is the concurrency guard: only one transaction can
    // claim a given remaining seat, even when requests arrive simultaneously.
    const claimed = await tx.event.updateMany({
      where: { id: eventId, dateTime: { gt: now }, availableSeats: { gte: tickets } },
      data: { availableSeats: { decrement: tickets } },
    });
    if (claimed.count !== 1) throw new AppError("Insufficient seats available", 409);

    const totalPrice = event.ticketPrice.mul(tickets);
    const booking = await tx.booking.create({
      data: { userId, eventId, tickets, totalPrice },
      include: bookingInclude,
    });
    return serializeBooking(booking);
  });
}

export async function listUserBookings(userId: string) {
  const bookings = await prisma.booking.findMany({
    where: { userId },
    include: bookingInclude,
    orderBy: { bookedAt: "desc" },
  });
  return bookings.map(serializeBooking);
}

export async function cancelBooking(userId: string, bookingId: string) {
  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new AppError("Booking not found", 404);
    if (booking.userId !== userId) throw new AppError("You can only cancel your own bookings", 403);
    if (booking.status !== BookingStatus.CONFIRMED) throw new AppError("Booking is already cancelled", 409);

    const event = await tx.event.findUnique({ where: { id: booking.eventId } });
    if (!event) throw new AppError("Event not found", 404);
    if (event.dateTime <= new Date()) throw new AppError("Bookings cannot be cancelled after the event starts", 400);

    const changed = await tx.booking.updateMany({
      where: { id: bookingId, userId, status: BookingStatus.CONFIRMED },
      data: { status: BookingStatus.CANCELLED },
    });
    if (changed.count !== 1) throw new AppError("Booking is already cancelled", 409);
    await tx.event.update({
      where: { id: booking.eventId },
      data: { availableSeats: { increment: booking.tickets } },
    });
    const cancelled = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingInclude });
    return serializeBooking(cancelled);
  });
}
