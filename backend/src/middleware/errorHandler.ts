import type { NextFunction, Request, Response } from "express";

/**
 * Operational application error carrying an HTTP status code.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * Fallback handler for unmatched routes.
 */
export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    error: {
      message: "Route not found",
    },
  });
}

/**
 * Central Express error-handling middleware producing a consistent JSON error payload.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof SyntaxError && "status" in err && err.status === 400) {
    res.status(400).json({
      error: {
        message: "Malformed JSON request body",
      },
    });
    return;
  }

  const isProduction = process.env.NODE_ENV === "production";
  const message =
    !isProduction && err instanceof Error ? err.message : "Internal server error";

  res.status(500).json({
    error: {
      message,
    },
  });
}
