import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { api } from "./services/api";

vi.mock("./services/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

describe("event listing", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        events: [{
          id: "event-1", eventCode: "MUSIC-1", name: "City Sounds", venue: "Open Air",
          category: "Music", dateTime: "2027-08-20T19:30:00.000Z", ticketPrice: "25.00",
          availableSeats: 20,
        }],
      },
    } as never);
  });

  it("shows events returned by the API", async () => {
    render(<MemoryRouter><App /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "City Sounds" })).toBeTruthy();
    expect(screen.getByText("20 seats available")).toBeTruthy();
  });

  it("signs in and stores the API token and user", async () => {
    const signedInUser = { id: "user-1", name: "Sam Lee", email: "sam@example.com", role: "USER" as const };
    vi.mocked(api.post).mockResolvedValueOnce({ data: { user: signedInUser, token: "signed-token" } } as never);
    render(<MemoryRouter initialEntries={["/login"]}><App /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: signedInUser.email } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(localStorage.getItem("ticketing.token")).toBe("signed-token"));
    expect(JSON.parse(localStorage.getItem("ticketing.user") ?? "null")).toEqual(signedInUser);
    expect(await screen.findByText("Sam Lee")).toBeTruthy();
  });

  it("confirms a booking only after the API accepts it", async () => {
    localStorage.setItem("ticketing.token", "user-token");
    localStorage.setItem("ticketing.user", JSON.stringify({ id: "user-1", name: "Sam Lee", email: "sam@example.com", role: "USER" }));
    vi.mocked(api.post).mockResolvedValueOnce({ data: { booking: { id: "booking-1", tickets: 1, totalPrice: "25.00" } } } as never);
    render(<MemoryRouter><App /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Book tickets" }));
    expect((await screen.findByRole("status")).textContent).toContain("Booking confirmed: 1 ticket(s), $25.00.");
    expect(api.post).toHaveBeenCalledWith("/events/event-1/book", { tickets: 1 });
  });

  it("sends cancellation for the selected confirmed booking", async () => {
    localStorage.setItem("ticketing.token", "user-token");
    localStorage.setItem("ticketing.user", JSON.stringify({ id: "user-1", name: "Sam Lee", email: "sam@example.com", role: "USER" }));
    const booking = { id: "booking-1", tickets: 2, totalPrice: "50.00", status: "CONFIRMED", event: {
      id: "event-1", eventCode: "MUSIC-1", name: "City Sounds", venue: "Open Air", category: "Music",
      dateTime: "2027-08-20T19:30:00.000Z", ticketPrice: "25.00", availableSeats: 20,
    } };
    vi.mocked(api.get).mockResolvedValue({ data: { bookings: [booking] } } as never);
    vi.mocked(api.post).mockResolvedValueOnce({ data: { booking: { ...booking, status: "CANCELLED" } } } as never);
    render(<MemoryRouter initialEntries={["/bookings"]}><App /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel booking" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/bookings/booking-1/cancel"));
    expect((await screen.findByRole("status")).textContent).toContain("Booking cancelled.");
  });
});
