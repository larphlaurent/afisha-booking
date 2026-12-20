import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AdminLayout from './components/AdminLayout'
import Layout from './components/Layout'
import BookingPage from './pages/BookingPage'
import EventPage from './pages/EventPage'
import EventsPage from './pages/EventsPage'
import NotFoundPage from './pages/NotFoundPage'
import SeatsPage from './pages/SeatsPage'
import AdminBookingsPage from './pages/admin/AdminBookingsPage'
import AdminEventEditPage from './pages/admin/AdminEventEditPage'
import AdminEventsPage from './pages/admin/AdminEventsPage'
import AdminLoginPage from './pages/admin/AdminLoginPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<EventsPage />} />
          <Route path="/events/:id" element={<EventPage />} />
          <Route path="/sessions/:id" element={<SeatsPage />} />
          <Route path="/booking/:code" element={<BookingPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/events" replace />} />
          <Route path="events" element={<AdminEventsPage />} />
          <Route path="events/new" element={<AdminEventEditPage />} />
          <Route path="events/:id" element={<AdminEventEditPage />} />
          <Route path="bookings" element={<AdminBookingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}