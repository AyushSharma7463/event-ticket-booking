import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { Role } from "../../src/generated/prisma/enums.js";
import { authenticate, authorize } from "../../src/middleware/auth.js";
import { AppError } from "../../src/middleware/errorHandler.js";
import {
  hashPassword,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from "../../src/modules/auth/auth.service.js";

function createMockResponse(): Response {
  return {} as Response;
}

describe("Auth Unit Tests", () => {
  describe("Password hashing", () => {
    it("hashes password and never stores plain text", async () => {
      const hash = await hashPassword("Secret123!");

      expect(hash).not.toBe("Secret123!");
      expect(hash.startsWith("$2")).toBe(true);
      await expect(verifyPassword("Secret123!", hash)).resolves.toBe(true);
      await expect(verifyPassword("WrongPass!", hash)).resolves.toBe(false);
    });
  });

  describe("JWT signing and verification", () => {
    it("signs and verifies a token containing userId, email, and role", () => {
      const token = signAccessToken({
        userId: "user-uuid-123",
        email: "alice@example.com",
        role: Role.USER,
      });

      const payload = verifyAccessToken(token);
      expect(payload.userId).toBe("user-uuid-123");
      expect(payload.email).toBe("alice@example.com");
      expect(payload.role).toBe(Role.USER);
    });

    it("throws AppError 401 for a tampered or invalid token", () => {
      expect(() => verifyAccessToken("invalid.jwt.token")).toThrow(AppError);
      try {
        verifyAccessToken("invalid.jwt.token");
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).statusCode).toBe(401);
      }
    });
  });

  describe("authenticate middleware", () => {
    it("attaches req.user and calls next() for a valid Bearer token", () => {
      const token = signAccessToken({
        userId: "user-uuid-456",
        email: "bob@example.com",
        role: Role.ADMIN,
      });

      const req = {
        headers: {
          authorization: `Bearer ${token}`,
        },
      } as Request;
      const res = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      authenticate(req, res, next);

      expect(next).toHaveBeenCalledWith();
      expect(req.user).toEqual({
        userId: "user-uuid-456",
        email: "bob@example.com",
        role: Role.ADMIN,
      });
    });

    it("calls next(AppError 401) when Authorization header is missing", () => {
      const req = { headers: {} } as Request;
      const res = createMockResponse();
      const next = vi.fn();

      authenticate(req, res, next as unknown as NextFunction);

      expect(next).toHaveBeenCalledTimes(1);
      const err = next.mock.calls[0]?.[0] as AppError;
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(401);
    });
  });

  describe("authorize middleware", () => {
    it("allows requests when req.user.role is in allowedRoles", () => {
      const req = {
        user: { userId: "1", email: "admin@example.com", role: Role.ADMIN },
      } as Request;
      const res = createMockResponse();
      const next = vi.fn();

      authorize(Role.ADMIN)(req, res, next as unknown as NextFunction);

      expect(next).toHaveBeenCalledWith();
    });

    it("calls next(AppError 403) when req.user.role is insufficient", () => {
      const req = {
        user: { userId: "2", email: "user@example.com", role: Role.USER },
      } as Request;
      const res = createMockResponse();
      const next = vi.fn();

      authorize(Role.ADMIN)(req, res, next as unknown as NextFunction);

      const err = next.mock.calls[0]?.[0] as AppError;
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(403);
    });
  });
});
