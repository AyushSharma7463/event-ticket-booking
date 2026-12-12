import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { disconnectPrisma, prisma } from "../../src/config/prisma.js";
import { Role } from "../../src/generated/prisma/enums.js";
import { hashPassword, signAccessToken } from "../../src/modules/auth/auth.service.js";

describe("Bookings API integration", () => {
  let userId: string;
  let otherUserToken: string;
  let token: string;
  let eventId: string;

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    const password = await hashPassword("Password123!");
    const user = await prisma.user.create({
      data: { name: "Booking User", email: "booking@example.com", password },
    });
    const other = await prisma.user.create({
      data: { name: "Other User", email: "other@example.com", password },
    });
    userId = user.id;
    token = signAccessToken({ userId: user.id, email: user.email, role: user.role });
    otherUserToken = signAccessToken({ userId: other.id, email: other.email, role: other.role });
    const event = await prisma.event.create({
      data: {
        eventCode: "BOOK-TEST",
        name: "Booking Test",
        venue: "Main Hall",
        category: "Music",
        dateTime: new Date(Date.now() + 86_400_000),
        ticketPrice: 24.5,
        totalSeats: 5,
        availableSeats: 5,
      },
    });
    eventId = event.id;
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await disconnectPrisma();
  });

  it("requires authentication and validates a positive integer quantity", async () => {
    expect((await request(app).post(`/api/events/${eventId}/book`).send({ tickets: 1 })).status).toBe(401);
    const invalid = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 0 });
    expect(invalid.status).toBe(400);
  });

  it("books atomically at the current price and only lists the caller's bookings", async () => {
    const booked = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 2 });
    expect(booked.status).toBe(201);
    expect(booked.body.booking).toMatchObject({ tickets: 2, totalPrice: "49.00", status: "CONFIRMED" });
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).availableSeats).toBe(3);

    await prisma.event.update({ where: { id: eventId }, data: { ticketPrice: 30 } });
    const mine = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.bookings).toHaveLength(1);
    expect(mine.body.bookings[0].totalPrice).toBe("49.00");
    expect((await request(app).get("/api/bookings/me").set("Authorization", `Bearer ${otherUserToken}`)).body.bookings).toHaveLength(0);
  });

  it("rejects overselling and permits only one cancellation by the owner", async () => {
    const full = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 6 });
    expect(full.status).toBe(409);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).availableSeats).toBe(5);

    const created = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 2 });
    const bookingId = created.body.booking.id;
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${otherUserToken}`)).status).toBe(403);
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${token}`)).status).toBe(200);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).availableSeats).toBe(5);
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", `Bearer ${token}`)).status).toBe(409);
  });

  it("does not oversell when booking requests race", async () => {
    const results = await Promise.all([
      request(app).post(`/api/events/${eventId}/book`).set("Authorization", `Bearer ${token}`).send({ tickets: 4 }),
      request(app).post(`/api/events/${eventId}/book`).set("Authorization", `Bearer ${otherUserToken}`).send({ tickets: 4 }),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).availableSeats).toBe(1);
    expect(await prisma.booking.count({ where: { eventId } })).toBe(1);
  });

  it("rolls back the seat claim if booking persistence fails", async () => {
    const invalidUserToken = signAccessToken({
      userId: "00000000-0000-4000-8000-000000000001",
      email: "missing@example.com",
      role: Role.USER,
    });
    const failed = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${invalidUserToken}`)
      .send({ tickets: 2 });
    expect(failed.status).toBe(500);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).availableSeats).toBe(5);
  });

  it("rejects booking and cancellation after an event starts", async () => {
    const alreadyStarted = await prisma.event.create({
      data: {
        eventCode: "PAST-TEST", name: "Past event", venue: "Main Hall", category: "Music",
        dateTime: new Date(Date.now() - 1_000), ticketPrice: 20, totalSeats: 3, availableSeats: 3,
      },
    });
    const pastBooking = await request(app)
      .post(`/api/events/${alreadyStarted.id}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 1 });
    expect(pastBooking.status).toBe(400);

    const futureBooking = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 1 });
    await prisma.event.update({ where: { id: eventId }, data: { dateTime: new Date(Date.now() - 1_000) } });
    const cancellation = await request(app)
      .post(`/api/bookings/${futureBooking.body.booking.id}/cancel`)
      .set("Authorization", `Bearer ${token}`);
    expect(cancellation.status).toBe(400);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: futureBooking.body.booking.id } })).status).toBe("CONFIRMED");
  });
});
