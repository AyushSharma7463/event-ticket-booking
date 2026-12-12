import type { NextFunction, Request, Response } from "express";
import { z, type ZodType } from "zod";
import { AppError } from "./errorHandler.js";

const uuidSchema = z.string().uuid();

/**
 * Validates that a route parameter is a valid UUID, throwing 400 AppError otherwise.
 */
export function parseUuid(value: unknown, label = "ID"): string {
  const result = uuidSchema.safeParse(value);
  if (!result.success) {
    throw new AppError(`Invalid ${label}`, 400);
  }
  return result.data;
}

/**
 * Validates and replaces req.body against a Zod schema, forwarding a 400 AppError on failure.
 */
export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }));
      next(new AppError("Validation failed", 400, details));
      return;
    }

    req.body = result.data;
    next();
  };
}
