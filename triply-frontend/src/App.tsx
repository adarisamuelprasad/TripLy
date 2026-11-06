import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect } from "react";
import Navbar from "./components/Navbar";
import Footer from "./components/common/Footer";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Profile from "./pages/Profile";
import PostRide from "./pages/PostRide";
import AdminDashboard from "./pages/AdminDashboard";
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

/** Routes that render without the marketing footer (focused/auth/admin screens). */
const NO_FOOTER = ["/login", "/register", "/admin", "/payments", "/payment-success"];
const NO_FOOTER_PREFIXES = ["/track/", "/share/"];

const Shell = () => {
  const { pathname } = useLocation();

  // Start each screen at the top
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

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
          <Route path="/admin" element={<AdminDashboard />} />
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
        <Shell />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
