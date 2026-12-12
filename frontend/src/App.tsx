import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { api } from "./services/api";
import "./styles.css";
import "./detail.css";

type User = { id: string; name: string; email: string; role: "USER" | "ADMIN" };
type EventItem = {
  id: string; eventCode: string; name: string; venue: string; category: string;
  dateTime: string; ticketPrice: string; availableSeats: number;
};
type Booking = { id: string; tickets: number; totalPrice: string; status: string; event: EventItem };

function getError(error: unknown): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { error?: { message?: string } } } }).response;
    if (response?.data?.error?.message) return response.data.error.message;
  }
  return "Could not reach the server. Please try again.";
}

export default function App() {
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem("ticketing.user");
    return stored ? JSON.parse(stored) as User : null;
  });
  const [notice, setNotice] = useState("");
  const logout = () => {
    localStorage.removeItem("ticketing.token");
    localStorage.removeItem("ticketing.user");
    setUser(null);
    setNotice("You have signed out.");
  };
  return <>
    <header className="topbar"><Link className="brand" to="/">TICKET / CLUB</Link><nav>
      <Link to="/">Discover</Link>{user && <Link to="/bookings">My bookings</Link>}
      {user?.role === "ADMIN" && <Link to="/admin">Manage events</Link>}
    </nav><div className="account">{user ? <><span>{user.name}</span><button className="quiet" onClick={logout}>Sign out</button></> : <Link className="button small" to="/login">Sign in</Link>}</div></header>
    {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")}>×</button></div>}
    <main><Routes>
      <Route path="/" element={<EventsPage user={user} setNotice={setNotice} />} />
      <Route path="/events/:id" element={<EventDetailPage user={user} setNotice={setNotice} />} />
      <Route path="/login" element={<AuthPage onAuth={(next) => { setUser(next); setNotice(`Welcome, ${next.name}.`); }} />} />
      <Route path="/bookings" element={user ? <BookingsPage setNotice={setNotice} /> : <SignInPrompt />} />
      <Route path="/admin" element={user?.role === "ADMIN" ? <AdminPage setNotice={setNotice} /> : <SignInPrompt />} />
      <Route path="*" element={<EventsPage user={user} setNotice={setNotice} />} />
    </Routes></main>
    <footer>Find your next good night out. <span>Tickets are booked securely through our event booking system.</span></footer>
  </>;
}

function EventsPage({ user, setNotice }: { user: User | null; setNotice: (message: string) => void }) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async (filters: { search?: string; category?: string } = {}) => {
    setLoading(true); setError("");
    try {
      const response = await api.get<{ events: EventItem[] }>("/events/search", { params: filters });
      setEvents(response.data.events);
    } catch (reason) { setError(getError(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function searchEvents(event: FormEvent) {
    event.preventDefault();
    await load({ ...(search.trim() ? { search: search.trim() } : {}), ...(category ? { category } : {}) });
  }
  async function book(eventId: string, tickets: number) {
    if (!user) { setNotice("Sign in before booking tickets."); return; }
    try {
      const result = await api.post<{ booking: Booking }>(`/events/${eventId}/book`, { tickets });
      setNotice(`Booking confirmed: ${result.data.booking.tickets} ticket(s), $${result.data.booking.totalPrice}.`);
      await load({ ...(search.trim() ? { search: search.trim() } : {}), ...(category ? { category } : {}) });
    } catch (reason) { setNotice(getError(reason)); }
  }
  return <>
    <section className="hero"><p className="eyebrow">LIVE EXPERIENCES, CLOSE TO YOU</p><h1>Make a night<br /><em>of it.</em></h1><p className="intro">Find the shows, talks and gatherings that make the week feel different.</p><form className="searchbar" onSubmit={searchEvents}><label className="sr-only" htmlFor="search">Search events</label><input id="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Artist, venue or event" /><label className="sr-only" htmlFor="category">Category</label><select id="category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option><option>Music</option><option>Technology</option><option>Sports</option><option>Arts</option></select><button className="button">Find events <span>↗</span></button></form></section>
    <section className="events-section"><div className="section-head"><div><p className="eyebrow">WHAT'S COMING UP</p><h2>Upcoming events</h2></div><span className="count">{events.length.toString().padStart(2, "0")} EVENTS</span></div>
      {loading ? <p className="state">Finding events…</p> : error ? <div className="state error">{error}<button className="quiet" onClick={() => void load()}>Try again</button></div> : events.length === 0 ? <p className="state">No upcoming events match your search.</p> : <div className="event-grid">{events.map((item, index) => <EventCard key={item.id} event={item} index={index} action={<BookControl event={item} onBook={(tickets) => book(item.id, tickets)} />} />)}</div>}
    </section>
  </>;
}

function BookControl({ event, onBook }: { event: EventItem; onBook: (tickets: number) => void }) {
  const [tickets, setTickets] = useState(1);
  return <div className="book-control"><label>Tickets <select value={tickets} onChange={(e) => setTickets(Number(e.target.value))}>{Array.from({ length: Math.min(event.availableSeats, 8) }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></label><button className="button small" disabled={event.availableSeats === 0} onClick={() => onBook(tickets)}>{event.availableSeats ? "Book tickets" : "Sold out"}</button></div>;
}

function EventCard({ event, index, action }: { event: EventItem; index: number; action?: ReactNode }) {
  const date = new Date(event.dateTime);
  return <article className="event-card"><div className={`event-art art-${index % 4}`}><span>{event.category}</span><strong>{event.eventCode.slice(0, 2)}</strong><small>{event.eventCode}</small></div><div className="event-info"><div className="event-date"><span>{date.toLocaleDateString("en-US", { month: "short" }).toUpperCase()}</span><b>{date.getDate().toString().padStart(2, "0")}</b><span>{date.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase()}</span></div><div className="event-title"><p className="eyebrow">{event.category.toUpperCase()} · {date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p><h3><Link to={`/events/${event.id}`}>{event.name}</Link></h3><p>{event.venue}</p><div className="event-meta"><b>${event.ticketPrice}</b><span>{event.availableSeats} seats available</span></div>{action}</div><Link className="arrow" aria-label={`View ${event.name}`} to={`/events/${event.id}`}>↗</Link></div></article>;
}

function EventDetailPage({ user, setNotice }: { user: User | null; setNotice: (message: string) => void }) {
  const { id = "" } = useParams();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void api.get<{ event: EventItem }>(`/events/${id}`)
      .then((response) => { if (active) setEvent(response.data.event); })
      .catch((reason: unknown) => { if (active) setError(getError(reason)); });
    return () => { active = false; };
  }, [id]);
  async function book(tickets: number) {
    if (!event) return;
    if (!user) { setNotice("Sign in before booking tickets."); return; }
    try {
      const response = await api.post<{ booking: Booking }>(`/events/${event.id}/book`, { tickets });
      setNotice(`Booking confirmed: ${response.data.booking.tickets} ticket(s), $${response.data.booking.totalPrice}.`);
      const refreshed = await api.get<{ event: EventItem }>(`/events/${event.id}`);
      setEvent(refreshed.data.event);
    } catch (reason) { setNotice(getError(reason)); }
  }
  if (error) return <section className="form-panel"><p role="alert" className="error">{error}</p><Link to="/">Back to events</Link></section>;
  if (!event) return <p className="state">Loading event…</p>;
  const date = new Date(event.dateTime);
  return <section className="detail-panel"><p className="eyebrow">{event.category.toUpperCase()} · {event.eventCode}</p><h1>{event.name}</h1><p className="detail-place">{event.venue}</p><p>{date.toLocaleString([], { dateStyle: "full", timeStyle: "short" })}</p><div className="event-meta"><b>${event.ticketPrice} per ticket</b><span>{event.availableSeats} seats available</span></div><BookControl event={event} onBook={(tickets) => void book(tickets)} /><Link className="text-button" to="/">← Back to events</Link></section>;
}

function AuthPage({ onAuth }: { onAuth: (user: User) => void }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget);
    const payload = Object.fromEntries(data.entries());
    try {
      if (register) await api.post("/auth/register", payload);
      const response = await api.post<{ user: User; token: string }>("/auth/login", { email: payload.email, password: payload.password });
      localStorage.setItem("ticketing.token", response.data.token);
      localStorage.setItem("ticketing.user", JSON.stringify(response.data.user));
      onAuth(response.data.user); navigate("/");
    } catch (reason) { setError(getError(reason)); }
  }
  return <section className="form-panel"><p className="eyebrow">YOUR NEXT NIGHT STARTS HERE</p><h1>{register ? "Create an account" : "Welcome back"}</h1><p>Sign in to book and manage your tickets.</p><form onSubmit={submit}>{register && <label>Your name<input required name="name" autoComplete="name" /></label>}<label>Email address<input required type="email" name="email" autoComplete="email" /></label><label>Password<input required minLength={register ? 6 : 1} type="password" name="password" autoComplete={register ? "new-password" : "current-password"} /></label>{error && <p role="alert" className="error">{error}</p>}<button className="button">{register ? "Create account" : "Sign in"}</button></form><button className="text-button" onClick={() => setRegister(!register)}>{register ? "Already registered? Sign in" : "New here? Create an account"}</button></section>;
}

function SignInPrompt() { return <section className="form-panel"><h1>Sign in to continue</h1><p>Your bookings and event tools are tied to your account.</p><Link className="button" to="/login">Go to sign in</Link></section>; }

function BookingsPage({ setNotice }: { setNotice: (message: string) => void }) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try { const response = await api.get<{ bookings: Booking[] }>("/bookings/me"); setBookings(response.data.bookings); }
    catch (reason) { setError(getError(reason)); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  async function cancel(id: string) {
    try { await api.post(`/bookings/${id}/cancel`); setNotice("Booking cancelled. Your seats are available again."); await reload(); }
    catch (reason) { setNotice(getError(reason)); }
  }
  return <section className="events-section"><p className="eyebrow">YOUR PLANS</p><h1>My bookings</h1>{error && <p role="alert" className="error">{error}</p>}{bookings.length === 0 ? <p className="state">No bookings yet. Find an event to get started.</p> : <div className="event-grid">{bookings.map((booking, index) => <EventCard key={booking.id} event={booking.event} index={index} action={<div className="booking-status"><span>{booking.tickets} tickets · ${booking.totalPrice} · {booking.status}</span>{booking.status === "CONFIRMED" && new Date(booking.event.dateTime) > new Date() && <button className="quiet" onClick={() => void cancel(booking.id)}>Cancel booking</button>}</div>} />)}</div>}</section>;
}

function AdminPage({ setNotice }: { setNotice: (message: string) => void }) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [error, setError] = useState("");
  const reload = useCallback(async () => { try { const response = await api.get<{ events: EventItem[] }>("/events", { params: { upcoming: "false" } }); setEvents(response.data.events); } catch (reason) { setError(getError(reason)); } }, []);
  useEffect(() => { void reload(); }, [reload]);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    const payload = {
      ...Object.fromEntries(data.entries()),
      dateTime: new Date(String(data.get("dateTime"))).toISOString(),
      ticketPrice: Number(data.get("ticketPrice")),
      totalSeats: Number(data.get("totalSeats")),
    };
    try { await api.post("/events", payload); form.reset(); setNotice("Event created."); await reload(); } catch (reason) { setError(getError(reason)); }
  }
  async function update(item: EventItem) {
    const name = window.prompt("Update event name", item.name);
    if (!name?.trim()) return;
    try { await api.put(`/events/${item.id}`, { name: name.trim() }); setNotice("Event updated."); await reload(); } catch (reason) { setError(getError(reason)); }
  }
  async function addSeats(item: EventItem) {
    const raw = window.prompt("How many seats should be added?");
    if (!raw) return;
    const seats = Number(raw);
    if (!Number.isSafeInteger(seats) || seats < 1) { setError("Enter a positive whole number of seats."); return; }
    try { await api.post(`/events/${item.id}/add-seats`, { seats }); setNotice("Seats added."); await reload(); } catch (reason) { setError(getError(reason)); }
  }
  async function remove(item: EventItem) {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    try { await api.delete(`/events/${item.id}`); setNotice("Event deleted."); await reload(); } catch (reason) { setError(getError(reason)); }
  }
  return <section className="events-section"><p className="eyebrow">ADMINISTRATION</p><h1>Manage events</h1>{error && <p className="error" role="alert">{error}</p>}<form className="admin-form" onSubmit={(e) => void create(e)}><h2>Create event</h2><div className="field-grid"><label>Event code<input name="eventCode" required /></label><label>Name<input name="name" required /></label><label>Venue<input name="venue" required /></label><label>Category<input name="category" required /></label><label>Date and time<input name="dateTime" type="datetime-local" required /></label><label>Ticket price<input name="ticketPrice" type="number" min="0" step="0.01" required /></label><label>Total seats<input name="totalSeats" type="number" min="0" step="1" required /></label></div><button className="button">Create event</button></form>{events.map((item) => <article className="admin-row" key={item.id}><div><b>{item.name}</b><span>{item.eventCode} · {item.availableSeats} seats</span></div><button className="quiet" onClick={() => void update(item)}>Edit</button><button className="quiet" onClick={() => void addSeats(item)}>Add seats</button><button className="quiet danger" onClick={() => void remove(item)}>Delete</button></article>)}</section>;
}
