import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { disconnectPrisma, prisma } from "../../src/config/prisma.js";
import { Role } from "../../src/generated/prisma/enums.js";
import { hashPassword, signAccessToken } from "../../src/modules/auth/auth.service.js";

describe("Events API Integration Tests", () => {
  let adminToken: string;
  let userToken: string;
  let userId: string;

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await hashPassword("Password123!");

    const admin = await prisma.user.create({
      data: {
        name: "Admin User",
        email: "admin@example.com",
        password: passwordHash,
        role: Role.ADMIN,
      },
    });
    adminToken = signAccessToken({
      userId: admin.id,
      email: admin.email,
      role: admin.role,
    });

    const user = await prisma.user.create({
      data: {
        name: "Regular User",
        email: "user@example.com",
        password: passwordHash,
        role: Role.USER,
      },
    });
    userId = user.id;
    userToken = signAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await disconnectPrisma();
  });

  const sampleEventPayload = {
    eventCode: "ROCK-2027",
    name: "Rock Night Live",
    venue: "City Arena",
    category: "Music",
    dateTime: "2027-08-20T19:30:00.000Z",
    ticketPrice: 75.5,
    totalSeats: 150,
  };

  describe("POST /api/events (Admin only)", () => {
    it("allows ADMIN to create an event with availableSeats equal to totalSeats", async () => {
      const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({
        eventCode: "ROCK-2027",
        name: "Rock Night Live",
        venue: "City Arena",
        category: "Music",
        ticketPrice: "75.50",
        totalSeats: 150,
        availableSeats: 150,
      });
      expect(res.body.event.id).toEqual(expect.any(String));
    });

    it("rejects unauthenticated requests (401) and non-admin USER requests (403)", async () => {
      const unauth = await request(app).post("/api/events").send(sampleEventPayload);
      expect(unauth.status).toBe(401);

      const forbidden = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${userToken}`)
        .send(sampleEventPayload);
      expect(forbidden.status).toBe(403);
    });

    it("returns 409 Conflict for duplicate eventCode", async () => {
      await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      const duplicate = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...sampleEventPayload, eventCode: "rock-2027" });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error.message).toMatch(/eventCode|event code/i);
    });
  });

  describe("GET /api/events and GET /api/events/:id (Public)", () => {
    it("lists events publicly and supports category & search filtering", async () => {
      await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          eventCode: "TECH-2027",
          name: "TypeScript Summit",
          venue: "Convention Center",
          category: "Technology",
          dateTime: "2027-07-10T09:00:00.000Z",
          ticketPrice: 120,
          totalSeats: 300,
        });

      const allRes = await request(app).get("/api/events");
      expect(allRes.status).toBe(200);
      expect(allRes.body.events).toHaveLength(2);
      // Ordered by dateTime ascending: TECH-2027 (July) before ROCK-2027 (August)
      expect(allRes.body.events[0].eventCode).toBe("TECH-2027");
      expect(allRes.body.events[1].eventCode).toBe("ROCK-2027");

      const categoryRes = await request(app).get("/api/events?category=Music");
      expect(categoryRes.status).toBe(200);
      expect(categoryRes.body.events).toHaveLength(1);
      expect(categoryRes.body.events[0].eventCode).toBe("ROCK-2027");

      const searchRes = await request(app).get("/api/events?search=Summit");
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.events).toHaveLength(1);
      expect(searchRes.body.events[0].eventCode).toBe("TECH-2027");

      const categorySearchRes = await request(app).get(
        "/api/events?search=Technology",
      );
      expect(categorySearchRes.status).toBe(200);
      expect(categorySearchRes.body.events).toHaveLength(1);
      expect(categorySearchRes.body.events[0].eventCode).toBe("TECH-2027");
    });

    it("excludes past events by default and supports date range and price range filters", async () => {
      await prisma.event.createMany({
        data: [
          {
            eventCode: "PAST-2020",
            name: "Past Concert",
            venue: "Old Venue",
            category: "Music",
            dateTime: new Date("2020-01-15T18:00:00.000Z"),
            ticketPrice: 40,
            totalSeats: 100,
            availableSeats: 100,
          },
          {
            eventCode: "JAZZ-2027",
            name: "Jazz Evening",
            venue: "Blue Note",
            category: "Music",
            dateTime: new Date("2027-05-10T18:00:00.000Z"),
            ticketPrice: 50,
            totalSeats: 100,
            availableSeats: 100,
          },
          {
            eventCode: "TECH-2027",
            name: "TypeScript Summit",
            venue: "Convention Center",
            category: "Technology",
            dateTime: new Date("2027-07-10T09:00:00.000Z"),
            ticketPrice: 120,
            totalSeats: 300,
            availableSeats: 300,
          },
          {
            eventCode: "ROCK-2027",
            name: "Rock Night Live",
            venue: "City Arena",
            category: "Music",
            dateTime: new Date("2027-09-20T19:30:00.000Z"),
            ticketPrice: 200,
            totalSeats: 150,
            availableSeats: 150,
          },
        ],
      });

      const defaultPublic = await request(app).get("/api/events");
      expect(defaultPublic.status).toBe(200);
      expect(
        defaultPublic.body.events.map((e: { eventCode: string }) => e.eventCode),
      ).toEqual(["JAZZ-2027", "TECH-2027", "ROCK-2027"]);

      const dateRangeRes = await request(app).get(
        "/api/events?startDate=2027-06-01T00:00:00.000Z&endDate=2027-08-01T00:00:00.000Z",
      );
      expect(dateRangeRes.status).toBe(200);
      expect(
        dateRangeRes.body.events.map((e: { eventCode: string }) => e.eventCode),
      ).toEqual(["TECH-2027"]);

      const priceRangeRes = await request(app).get(
        "/api/events?minPrice=45&maxPrice=130",
      );
      expect(priceRangeRes.status).toBe(200);
      expect(
        priceRangeRes.body.events.map((e: { eventCode: string }) => e.eventCode),
      ).toEqual(["JAZZ-2027", "TECH-2027"]);

      const invalidPriceRange = await request(app).get(
        "/api/events?minPrice=150&maxPrice=50",
      );
      expect(invalidPriceRange.status).toBe(400);

      const invalidDateRange = await request(app).get(
        "/api/events?startDate=2027-08-01T00:00:00.000Z&endDate=2027-06-01T00:00:00.000Z",
      );
      expect(invalidDateRange.status).toBe(400);
    });

    it("fetches single event by ID and returns 404/400 appropriately", async () => {
      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      const eventId = created.body.event.id;
      const found = await request(app).get(`/api/events/${eventId}`);
      expect(found.status).toBe(200);
      expect(found.body.event.id).toBe(eventId);

      const missing = await request(app).get(
        "/api/events/00000000-0000-4000-8000-000000000000",
      );
      expect(missing.status).toBe(404);

      const invalidId = await request(app).get("/api/events/not-a-uuid");
      expect(invalidId.status).toBe(400);
    });
  });

  describe("PUT /api/events/:id and POST /api/events/:id/add-seats (plus PATCH aliases)", () => {
    it("allows ADMIN to update event via PUT /api/events/:id and add seats via POST /api/events/:id/add-seats", async () => {
      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      const eventId = created.body.event.id;

      const updated = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ venue: "Grand Stadium", ticketPrice: 99 });

      expect(updated.status).toBe(200);
      expect(updated.body.event.venue).toBe("Grand Stadium");
      expect(updated.body.event.ticketPrice).toBe("99.00");

      const addedSeats = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(addedSeats.status).toBe(200);
      expect(addedSeats.body.event.totalSeats).toBe(200);
      expect(addedSeats.body.event.availableSeats).toBe(200);
    });

    it("prevents reducing totalSeats below already-booked tickets via PUT /api/events/:id", async () => {
      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...sampleEventPayload, totalSeats: 100 });

      const eventId = created.body.event.id;

      // Simulate 30 already-booked tickets
      await prisma.event.update({
        where: { id: eventId },
        data: { availableSeats: 70 },
      });

      const invalidReduce = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ totalSeats: 20 });

      expect(invalidReduce.status).toBe(400);
      expect(invalidReduce.body.error.message).toMatch(/booked seats/i);

      const validReduce = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ totalSeats: 50 });

      expect(validReduce.status).toBe(200);
      expect(validReduce.body.event.totalSeats).toBe(50);
      expect(validReduce.body.event.availableSeats).toBe(20);
    });

    it("forbids non-admin users from PUT /api/events/:id and POST /api/events/:id/add-seats", async () => {
      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      const eventId = created.body.event.id;

      const putRes = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ venue: "Hijacked" });
      expect(putRes.status).toBe(403);

      const addSeatsRes = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ seats: 10 });
      expect(addSeatsRes.status).toBe(403);
    });

    it("keeps PATCH /api/events/:id and PATCH /api/events/:id/seats working as aliases", async () => {
      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      const eventId = created.body.event.id;

      const updated = await request(app)
        .patch(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ venue: "Alias Stadium" });
      expect(updated.status).toBe(200);
      expect(updated.body.event.venue).toBe("Alias Stadium");

      const addedSeats = await request(app)
        .patch(`/api/events/${eventId}/seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 25 });
      expect(addedSeats.status).toBe(200);
      expect(addedSeats.body.event.totalSeats).toBe(175);
      expect(addedSeats.body.event.availableSeats).toBe(175);
    });
  });

  describe("DELETE /api/events/:id (Admin only + booking history protection)", () => {
    it("deletes an event that has no booking history", async () => {
      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      const eventId = created.body.event.id;

      const delRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(delRes.status).toBe(200);

      const checkRes = await request(app).get(`/api/events/${eventId}`);
      expect(checkRes.status).toBe(404);
    });

    it("returns 409 Conflict when deleting an event with existing booking history", async () => {
      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      const eventId = created.body.event.id;

      await prisma.booking.create({
        data: {
          userId,
          eventId,
          tickets: 2,
          totalPrice: 151,
        },
      });

      const delRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(delRes.status).toBe(409);
      expect(delRes.body.error.message).toMatch(/booking/i);
    });

    it("forbids non-admin users from deleting events", async () => {
      const created = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(sampleEventPayload);

      const delRes = await request(app)
        .delete(`/api/events/${created.body.event.id}`)
        .set("Authorization", `Bearer ${userToken}`);

      expect(delRes.status).toBe(403);
    });
  });
});
