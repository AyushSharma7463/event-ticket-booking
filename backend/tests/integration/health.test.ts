import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../../src/app.js";

describe("Health & App Foundation", () => {
  it("GET /api/health returns 200 with ok status and ISO timestamp", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: "ok",
    });
    expect(typeof response.body.timestamp).toBe("string");
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
  });

  it("returns 404 JSON error for unknown routes", async () => {
    const response = await request(app).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        message: "Route not found",
      },
    });
  });
});
