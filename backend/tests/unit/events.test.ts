import { describe, expect, it } from "vitest";
import { AppError } from "../../src/middleware/errorHandler.js";
import {
  addSeatsSchema,
  createEventSchema,
  listEventsQuerySchema,
  updateEventSchema,
} from "../../src/modules/events/events.controller.js";
import { calculateUpdatedSeatCounts } from "../../src/modules/events/events.service.js";

describe("Events Unit Tests", () => {
  describe("calculateUpdatedSeatCounts", () => {
    it("recalculates availableSeats when totalSeats increases", () => {
      // 100 total, 70 available => 30 already booked
      const result = calculateUpdatedSeatCounts({
        currentTotalSeats: 100,
        currentAvailableSeats: 70,
        newTotalSeats: 120,
      });

      expect(result).toEqual({
        totalSeats: 120,
        availableSeats: 90,
      });
    });

    it("recalculates availableSeats when totalSeats decreases but remains >= booked seats", () => {
      // 100 total, 70 available => 30 already booked
      const result = calculateUpdatedSeatCounts({
        currentTotalSeats: 100,
        currentAvailableSeats: 70,
        newTotalSeats: 40,
      });

      expect(result).toEqual({
        totalSeats: 40,
        availableSeats: 10,
      });
    });

    it("throws AppError 400 if newTotalSeats is less than already booked seats", () => {
      // 100 total, 70 available => 30 already booked
      expect(() =>
        calculateUpdatedSeatCounts({
          currentTotalSeats: 100,
          currentAvailableSeats: 70,
          newTotalSeats: 25,
        }),
      ).toThrow(AppError);

      try {
        calculateUpdatedSeatCounts({
          currentTotalSeats: 100,
          currentAvailableSeats: 70,
          newTotalSeats: 25,
        });
      } catch (err) {
        expect((err as AppError).statusCode).toBe(400);
      }
    });
  });

  describe("Event validation schemas", () => {
    it("validates a valid createEventSchema payload", () => {
      const parsed = createEventSchema.parse({
        eventCode: "  conf-2026  ",
        name: "Tech Conference",
        venue: "Main Hall",
        category: "Technology",
        dateTime: "2027-06-15T18:00:00.000Z",
        ticketPrice: 49.99,
        totalSeats: 200,
      });

      expect(parsed.eventCode).toBe("CONF-2026");
      expect(parsed.totalSeats).toBe(200);
    });

    it("rejects negative ticketPrice or negative totalSeats", () => {
      expect(() =>
        createEventSchema.parse({
          eventCode: "CONF-1",
          name: "Bad Event",
          venue: "Hall",
          category: "Tech",
          dateTime: "2027-06-15T18:00:00.000Z",
          ticketPrice: -10,
          totalSeats: 50,
        }),
      ).toThrow();

      expect(() =>
        createEventSchema.parse({
          eventCode: "CONF-2",
          name: "Bad Event",
          venue: "Hall",
          category: "Tech",
          dateTime: "2027-06-15T18:00:00.000Z",
          ticketPrice: 10,
          totalSeats: -1,
        }),
      ).toThrow();
    });

    it("requires at least one field in updateEventSchema", () => {
      expect(() => updateEventSchema.parse({})).toThrow();
    });

    it("requires positive integer seats in addSeatsSchema", () => {
      expect(addSeatsSchema.parse({ seats: 25 })).toEqual({ seats: 25 });
      expect(() => addSeatsSchema.parse({ seats: 0 })).toThrow();
      expect(() => addSeatsSchema.parse({ seats: -5 })).toThrow();
      expect(() => addSeatsSchema.parse({ seats: 1.5 })).toThrow();
    });

    it("validates listEventsQuerySchema defaults and date/price range bounds", () => {
      const defaults = listEventsQuerySchema.parse({});
      expect(defaults.upcoming).toBe(true);

      const filtered = listEventsQuerySchema.parse({
        category: " Music ",
        search: " Arena ",
        startDate: "2027-01-01T00:00:00.000Z",
        endDate: "2027-12-31T23:59:59.000Z",
        minPrice: "10",
        maxPrice: "100.5",
        upcoming: "false",
      });
      expect(filtered.category).toBe("Music");
      expect(filtered.search).toBe("Arena");
      expect(filtered.minPrice).toBe(10);
      expect(filtered.maxPrice).toBe(100.5);
      expect(filtered.upcoming).toBe(false);

      expect(() =>
        listEventsQuerySchema.parse({ minPrice: "200", maxPrice: "50" }),
      ).toThrow();
      expect(() =>
        listEventsQuerySchema.parse({
          startDate: "2027-12-31T00:00:00.000Z",
          endDate: "2027-01-01T00:00:00.000Z",
        }),
      ).toThrow();
    });
  });
});
