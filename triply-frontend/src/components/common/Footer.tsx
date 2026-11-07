import { Link } from "react-router-dom";
import Logo from "./Logo";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Find a ride", to: "/dashboard" },
      { label: "Offer a ride", to: "/post-ride" },
      { label: "My bookings", to: "/my-bookings" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", to: "/login" },
      { label: "Create account", to: "/register" },
      { label: "Profile", to: "/profile" },
    ],
  },
  {
    title: "Payments",
    links: [
      { label: "Wallet & reports", to: "/payment-reports" },
      { label: "Payment history", to: "/history" },
    ],
  },
];

const Footer = () => (
  <footer className="mt-auto border-t border-border bg-card/60">
    <div className="page-container py-12">
      <div className="grid gap-10 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div className="max-w-xs space-y-3">
          <Logo size="sm" />
          <p className="text-sm text-muted-foreground">
            Share intercity rides with people going your way. Split the cost, cut the emissions.
          </p>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h4 className="mb-3 text-sm font-semibold text-foreground">{col.title}</h4>
            <ul className="space-y-2">
              {col.links.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row">
        <p>© {new Date().getFullYear()} TripLy. All rights reserved.</p>
        <p>Made for travellers across India</p>
      </div>
    </div>
  </footer>
);

export default Footer;
