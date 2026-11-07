import axios from "@/services/axiosConfig";
import { API_URL } from "@/config";
import { Ride } from "@/services/rideService";
import { Booking } from "@/services/bookingService";

const A = `${API_URL}/admin`;

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role: "ROLE_ADMIN" | "ROLE_DRIVER" | "ROLE_PASSENGER" | string;
  blocked?: boolean;
  driverVerified?: boolean;
  emailVerified?: boolean;
  demoAccount?: boolean;
  vehicleModel?: string;
  licensePlate?: string;
  capacity?: number;
  walletBalance?: number;
  averageRating?: number;
  reviewCount?: number;
  createdAt?: string;
}

export type AdminRide = Ride & { cancelled?: boolean; createdAt?: string };
export type AdminBooking = Booking & { createdAt?: string };

export interface AdminPayment {
  id: number;
  amount: number;
  status: string;
  type?: string;
  transactionId?: string;
  createdAt?: string;
  booking?: AdminBooking;
}

export interface Overview {
  users: { total: number; drivers: number; passengers: number; admins: number; blocked: number; unverifiedDrivers: number; newThisWeek: number };
  rides: { total: number; upcoming: number; live: number; completed: number; cancelled: number };
  bookings: { total: number; byStatus: Record<string, number> };
  payments: { collected: number; pendingCash: number; refunded: number; count: number };
  attention: { kind: string; text: string; userId?: number; rideId?: number; bookingId?: number }[];
  recent: { kind: string; text: string; at: string; userId?: number; rideId?: number; bookingId?: number }[];
}

export interface UserDetails {
  user: AdminUser;
  ridesAsDriver: AdminRide[];
  bookings: AdminBooking[];
  payments: AdminPayment[];
  reviewsReceived: AdminReview[];
  reviewsGiven: AdminReview[];
}

export interface LiveTrip {
  rideId: number;
  source: string;
  destination: string;
  departureTime?: string;
  driverName?: string;
  driverPhone?: string;
  vehicle?: string;
  startedAt?: string;
  currentLat?: number | null;
  currentLng?: number | null;
  heading?: number | null;
  lastLocationAt?: string | null;
  passengers: number;
  shareToken?: string;
}

export interface AdminReview {
  id: number;
  rating: number;
  comment?: string;
  createdAt?: string;
  reviewer?: { id: number; name: string };
  reviewee?: { id: number; name: string; role?: string };
  ride?: { id: number; source: string; destination: string; departureTime?: string };
}

export type Audience = "ALL" | "DRIVERS" | "PASSENGERS";

export interface Announcement {
  id: number;
  title: string;
  message: string;
  audience: Audience;
  recipients: number;
  createdAt: string;
  sentBy?: string;
}

export interface SystemInfo {
  paymentsMode: "stripe-test" | "demo" | string;
  demoData: boolean;
  database: "UP" | "DOWN" | string;
  uptimeSeconds: number;
  javaVersion?: string;
  serverTime?: string;
  timezone?: string;
  liveTrips?: number;
}

const data = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const adminApi = {
  overview: () => data<Overview>(axios.get(`${A}/overview`)),
  system: () => data<SystemInfo>(axios.get(`${A}/system`)),

  users: () => data<AdminUser[]>(axios.get(`${A}/users`)),
  userDetails: (id: number) => data<UserDetails>(axios.get(`${A}/users/${id}/details`)),
  updateUser: (id: number, body: Partial<AdminUser>) => data<AdminUser>(axios.put(`${A}/users/${id}`, body)),
  blockUser: (id: number, blocked: boolean) => axios.post(`${A}/users/${id}/block`, null, { params: { blocked } }),
  verifyDriver: (id: number) => axios.post(`${A}/users/${id}/verify-driver`),
  deleteUser: (id: number) => axios.delete(`${A}/users/${id}`),

  rides: () => data<AdminRide[]>(axios.get(`${A}/rides`)),
  updateRide: (id: number, body: { farePerSeat?: number; availableSeats?: number; departureTime?: string }) =>
    data<AdminRide>(axios.put(`${A}/rides/${id}`, body)),
  cancelRide: (id: number, reason?: string) =>
    data<{ rideId: number; cancelledBookings: number; refunded: number }>(axios.post(`${A}/rides/${id}/cancel`, { reason })),

  bookings: () => data<AdminBooking[]>(axios.get(`${A}/bookings`)),
  cancelBooking: (id: number, reason?: string) => data<AdminBooking>(axios.post(`${A}/bookings/${id}/cancel`, { reason })),

  payments: () => data<AdminPayment[]>(axios.get(`${A}/payments`)),

  liveTrips: () => data<LiveTrip[]>(axios.get(`${A}/trips/live`)),
  endTrip: (rideId: number) => axios.post(`${A}/trips/${rideId}/complete`),

  reviews: () => data<AdminReview[]>(axios.get(`${A}/reviews`)),
  deleteReview: (id: number) => axios.delete(`${A}/reviews/${id}`),

  announcements: () => data<Announcement[]>(axios.get(`${A}/announcements`)),
  announce: (body: { title: string; message: string; audience: Audience }) =>
    data<Announcement>(axios.post(`${A}/announcements`, body)),

  refreshDemo: () => data<{ ok: boolean; message: string }>(axios.post(`${A}/demo/refresh`)),

  tripStatuses: (rideIds: number[]) =>
    rideIds.length
      ? data<Record<number, string>>(axios.get(`${API_URL}/tracking/status`, { params: { rideIds: rideIds.join(",") } }))
      : Promise.resolve({} as Record<number, string>),
};

/** The server's own reason ("The demo admin can only manage sample data") instead of a generic failure. */
export const apiError = (error: unknown, fallback = "Something went wrong") => {
  const d = (error as { response?: { data?: unknown } })?.response?.data;
  if (typeof d === "string" && d.length < 200) return d;
  return (d as { message?: string } | undefined)?.message || fallback;
};
