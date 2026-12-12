import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { disconnectPrisma, prisma } from "../../src/config/prisma.js";

describe("Auth API Integration Tests", () => {
  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await disconnectPrisma();
  });

  describe("POST /api/auth/register", () => {
    it("registers a new user with USER role, hashes password, and omits password from response", async () => {
      const response = await request(app).post("/api/auth/register").send({
        name: "Alice Johnson",
        email: "Alice@Example.com",
        password: "Password123!",
      });

      expect(response.status).toBe(201);
      expect(response.body.token).toEqual(expect.any(String));
      expect(response.body.user).toMatchObject({
        name: "Alice Johnson",
        email: "alice@example.com",
        role: "USER",
      });
      expect(response.body.user.id).toEqual(expect.any(String));
      expect(response.body.user.password).toBeUndefined();

      const savedUser = await prisma.user.findUnique({
        where: { email: "alice@example.com" },
      });
      expect(savedUser).not.toBeNull();
      expect(savedUser?.password).not.toBe("Password123!");
      expect(savedUser?.role).toBe("USER");
    });

    it("ignores any client-supplied ADMIN role and always assigns USER", async () => {
      const response = await request(app).post("/api/auth/register").send({
        name: "Sneaky User",
        email: "sneaky@example.com",
        password: "Password123!",
        role: "ADMIN",
      });

      expect(response.status).toBe(201);
      expect(response.body.user.role).toBe("USER");

      const savedUser = await prisma.user.findUnique({
        where: { email: "sneaky@example.com" },
      });
      expect(savedUser?.role).toBe("USER");
    });

    it("returns 409 Conflict when registering an already existing email", async () => {
      await request(app).post("/api/auth/register").send({
        name: "First User",
        email: "dup@example.com",
        password: "Password123!",
      });

      const duplicate = await request(app).post("/api/auth/register").send({
        name: "Second User",
        email: "DUP@example.com",
        password: "Password123!",
      });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error.message).toMatch(/email/i);
    });

    it("returns 400 Bad Request for invalid input payload", async () => {
      const response = await request(app).post("/api/auth/register").send({
        name: "",
        email: "not-an-email",
        password: "123",
      });

      expect(response.status).toBe(400);
      expect(response.body.error).toBeDefined();
    });
  });

  describe("POST /api/auth/login", () => {
    it("logs in a registered user and returns a valid JWT without password", async () => {
      await request(app).post("/api/auth/register").send({
        name: "Bob Smith",
        email: "bob@example.com",
        password: "Password123!",
      });

      const response = await request(app).post("/api/auth/login").send({
        email: "BOB@example.com",
        password: "Password123!",
      });

      expect(response.status).toBe(200);
      expect(response.body.token).toEqual(expect.any(String));
      expect(response.body.user).toMatchObject({
        name: "Bob Smith",
        email: "bob@example.com",
        role: "USER",
      });
      expect(response.body.user.password).toBeUndefined();
    });

    it("returns 401 Unauthorized for wrong password or unknown email", async () => {
      await request(app).post("/api/auth/register").send({
        name: "Bob Smith",
        email: "bob@example.com",
        password: "Password123!",
      });

      const wrongPassword = await request(app).post("/api/auth/login").send({
        email: "bob@example.com",
        password: "WrongPassword!",
      });
      expect(wrongPassword.status).toBe(401);

      const unknownEmail = await request(app).post("/api/auth/login").send({
        email: "nobody@example.com",
        password: "Password123!",
      });
      expect(unknownEmail.status).toBe(401);
    });
  });

  describe("GET /api/auth/me", () => {
    it("returns 401 without a Bearer token", async () => {
      const response = await request(app).get("/api/auth/me");
      expect(response.status).toBe(401);
    });

    it("returns authenticated user profile when valid JWT is supplied", async () => {
      const registerRes = await request(app).post("/api/auth/register").send({
        name: "Carol Danvers",
        email: "carol@example.com",
        password: "Password123!",
      });

      const meRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${registerRes.body.token}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body.user).toMatchObject({
        name: "Carol Danvers",
        email: "carol@example.com",
        role: "USER",
      });
      expect(meRes.body.user.password).toBeUndefined();
    });
  });
});
