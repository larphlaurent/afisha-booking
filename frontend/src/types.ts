export interface PagedResult<T> {
  items: T[]
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
}

export interface Venue {
  id: number
  name: string
  address: string
  rows: number
  seatsPerRow: number
}

export interface EventListItem {
  id: number
  title: string
  genre: string
  ageRating: number
  durationMinutes: number
  venueId: number
  venueName: string
  venueAddress: string
  nextSessionAt: string | null
  upcomingSessionsCount: number
}

export interface Filters {
  genres: string[]
  ageRatings: number[]
}

export interface SessionPublic {
  id: number
  startsAt: string
  seatsTotal: number
  seatsAvailable: number
}

export interface EventDetails {
  id: number
  title: string
  genre: string
  description: string
  ageRating: number
  durationMinutes: number
  venue: Venue
  sessions: SessionPublic[]
}

export interface Seat {
  row: number
  number: number
  isAvailable: boolean
}

export interface SessionSeats {
  sessionId: number
  eventId: number
  eventTitle: string
  genre: string
  ageRating: number
  durationMinutes: number
  startsAt: string
  venue: Venue
  seats: Seat[]
}

export interface SeatRef {
  row: number
  number: number
}

export interface SessionInfo {
  id: number
  eventId: number
  eventTitle: string
  startsAt: string
  venueName: string
  venueAddress: string
}

export interface Booking {
  code: string
  status: 'Active' | 'Cancelled'
  createdAt: string
  cancelledAt: string | null
  customerName: string
  email: string
  phone: string
  seatsCount: number
  seats: SeatRef[]
  session: SessionInfo
}

export interface LoginResponse {
  token: string
  username: string
  expiresAt: string
}

export interface AdminEventSummary {
  id: number
  title: string
  genre: string
  ageRating: number
  durationMinutes: number
  venueId: number
  venueName: string
  sessionsCount: number
  upcomingSessionsCount: number
  activeSeatsCount: number
}

export interface AdminSession {
  id: number
  startsAt: string
  seatsTotal: number
  seatsBooked: number
}

export interface AdminEventDetails {
  id: number
  title: string
  genre: string
  description: string
  ageRating: number
  durationMinutes: number
  venue: Venue
  sessions: AdminSession[]
}

export interface AdminBooking {
  id: number
  code: string
  status: 'Active' | 'Cancelled'
  createdAt: string
  cancelledAt: string | null
  customerName: string
  email: string
  phone: string
  seatsCount: number
  seats: SeatRef[]
  eventId: number
  eventTitle: string
  sessionId: number
  sessionStartsAt: string
  venueName: string
}

export interface EventUpsertPayload {
  title: string
  genre: string
  description: string
  durationMinutes: number
  ageRating: number
  venueId: number
}

export interface CreateBookingPayload {
  sessionId: number
  seats: SeatRef[]
  customerName: string
  email: string
  phone: string
}