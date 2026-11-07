import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import Navbar from "./components/Navbar";
import Footer from "./components/common/Footer";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Profile from "./pages/Profile";
import PostRide from "./pages/PostRide";
import NotFound from "./pages/NotFound";
import RideHistory from "./pages/RideHistory";
import MyBookings from "./pages/MyBookings";
import DriverRequests from "./pages/DriverRequests";
import Payment from "./pages/Payment";
import PaymentSuccess from "./pages/PaymentSuccess";
import PaymentHistory from "./pages/PaymentHistory";
import Payments from "./pages/Payments";
import TrackRide from "./pages/TrackRide";
import SharedTrip from "./pages/SharedTrip";

import "./services/axiosConfig"; // Import axios configuration

const queryClient = new QueryClient();

// The admin console is its own app (sidebar + top bar), loaded only when an admin opens it.
const AdminLayout = lazy(() => import("./admin/AdminLayout"));
const AdminOverview = lazy(() => import("./admin/pages/AdminOverview"));
const AdminUsers = lazy(() => import("./admin/pages/AdminUsers"));
const AdminRides = lazy(() => import("./admin/pages/AdminRides"));
const AdminBookings = lazy(() => import("./admin/pages/AdminBookings"));
const AdminPayments = lazy(() => import("./admin/pages/AdminPayments"));
const AdminTrips = lazy(() => import("./admin/pages/AdminTrips"));
const AdminReviews = lazy(() => import("./admin/pages/AdminReviews"));
const AdminAnnouncements = lazy(() => import("./admin/pages/AdminAnnouncements"));
const AdminSettings = lazy(() => import("./admin/pages/AdminSettings"));

/** Routes that render without the marketing footer (focused/auth screens). */
const NO_FOOTER = ["/login", "/register", "/payments", "/payment-success"];
const NO_FOOTER_PREFIXES = ["/track/", "/share/"];

/** Start each screen at the top. */
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const AdminFallback = () => (
  <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading admin console…</div>
);

/** The public site: top navigation, page, footer. */
const Shell = () => {
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1 pt-16">
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/post-ride" element={<PostRide />} />
          <Route path="/ride-history" element={<RideHistory />} />
          <Route path="/my-bookings" element={<MyBookings />} />
          <Route path="/requests" element={<DriverRequests />} />
          <Route path="/payments" element={<Payment />} />
          <Route path="/payment-reports" element={<Payments />} />
          <Route path="/payment-success" element={<PaymentSuccess />} />
          <Route path="/history" element={<PaymentHistory />} />
          <Route path="/track/:rideId" element={<TrackRide />} />
          <Route path="/share/:token" element={<SharedTrip />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!NO_FOOTER.includes(pathname) && !NO_FOOTER_PREFIXES.some((p) => pathname.startsWith(p)) && <Footer />}
    </div>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster position="top-right" closeButton />
      <BrowserRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <ScrollToTop />
        <Suspense fallback={<AdminFallback />}>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminOverview />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="rides" element={<AdminRides />} />
              <Route path="bookings" element={<AdminBookings />} />
              <Route path="payments" element={<AdminPayments />} />
              <Route path="trips" element={<AdminTrips />} />
              <Route path="reviews" element={<AdminReviews />} />
              <Route path="announcements" element={<AdminAnnouncements />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>
            <Route path="*" element={<Shell />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
