import { Car, Shield, User } from "lucide-react";

/** Public demo logins, seeded by the backend's DemoDataSeeder. Their passwords can't be changed. */
export const DEMO_PASSWORD = "Demo@1234";

export const demoAccounts = [
  {
    label: "Passenger",
    name: "Priya Sharma",
    email: "demo.passenger@triply.app",
    icon: User,
    hint: "Book & pay",
    landing: "/",
    tryThis: "Pay for a booking the driver has approved, then rate a trip that already happened.",
  },
  {
    label: "Driver",
    name: "Rahul Verma",
    email: "demo.driver@triply.app",
    icon: Car,
    hint: "Accept & drive",
    landing: "/",
    tryThis: "Accept a new seat request, start a trip that leaves soon and follow it on the map.",
  },
  {
    label: "Admin",
    name: "TripLy Admin",
    email: "demo.admin@triply.app",
    icon: Shield,
    hint: "Manage",
    landing: "/admin",
    tryThis: "Look through users, rides and payments. It can edit sample accounts only.",
  },
] as const;

export type DemoAccount = (typeof demoAccounts)[number];
