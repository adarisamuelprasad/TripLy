import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Car,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Radio,
  Search,
  Settings,
  ShieldAlert,
  Star,
  Sun,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Logo from "@/components/common/Logo";
import { authService } from "@/services/authService";
import { DemoAccounts } from "./demoAdmin";
import { adminApi } from "./adminApi";
import AdminSearch from "./AdminSearch";
import { Avatar } from "./kit";
import { cn } from "@/lib/utils";

type NavItem = { to: string; label: string; icon: React.ComponentType<{ className?: string }>; end?: boolean };

export const ADMIN_NAV: { group?: string; items: NavItem[] }[] = [
  { items: [{ to: "/admin", label: "Overview", icon: LayoutDashboard, end: true }] },
  { group: "People", items: [{ to: "/admin/users", label: "Users", icon: Users }] },
  {
    group: "Operations",
    items: [
      { to: "/admin/rides", label: "Rides", icon: Car },
      { to: "/admin/bookings", label: "Bookings", icon: Ticket },
      { to: "/admin/trips", label: "Live trips", icon: Radio },
    ],
  },
  { group: "Money", items: [{ to: "/admin/payments", label: "Payments", icon: Wallet }] },
  {
    group: "Community",
    items: [
      { to: "/admin/reviews", label: "Reviews", icon: Star },
      { to: "/admin/announcements", label: "Announcements", icon: Megaphone },
    ],
  },
  { group: "System", items: [{ to: "/admin/settings", label: "Settings", icon: Settings }] },
];

const titleFor = (pathname: string) =>
  ADMIN_NAV.flatMap((g) => g.items).find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to)))?.label ?? "Admin";

type Badges = Partial<Record<string, { n: number; tone: "success" | "warning" }>>;

const SidebarNav = ({ badges, onNavigate }: { badges: Badges; onNavigate?: () => void }) => (
  <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Admin">
    {ADMIN_NAV.map((g, gi) => (
      <div key={gi}>
        {g.group && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.group}</p>}
        <ul className="space-y-0.5">
          {g.items.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {(() => {
                  const b = badges[item.to];
                  if (!b || b.n <= 0) return null;
                  return (
                    <span
                      className={cn(
                        "inline-flex min-w-[20px] items-center justify-center gap-1 rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                        b.tone === "success" ? "bg-success/15 text-success" : "bg-warning/15 text-warning",
                      )}
                    >
                      {b.tone === "success" && <span className="h-1.5 w-1.5 rounded-full bg-success" />}
                      {b.n}
                    </span>
                  );
                })()}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    ))}
  </nav>
);

/**
 * The admin console: its own sidebar and top bar instead of the public site's navigation.
 * Every section of the platform is managed from here.
 */
const AdminLayout = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [user, setUser] = useState(authService.currentUser);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [badges, setBadges] = useState<Badges>({});
  const [apiOk, setApiOk] = useState<boolean | null>(null);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const isAdmin = user?.role === "ROLE_ADMIN" || user?.role === "ADMIN";
  const isDemoAdmin = user?.email === DemoAccounts.ADMIN;

  useEffect(() => authService.subscribe(setUser), []);

  // Admins only: everyone else goes back to the site.
  useEffect(() => {
    if (!user) navigate(`/login?redirect=${encodeURIComponent(pathname)}`, { replace: true });
    else if (!isAdmin) {
      toast.error("That area is for admins.");
      navigate("/", { replace: true });
    }
  }, [user, isAdmin, navigate, pathname]);

  // Where work is waiting (sidebar badges) and whether the API answers, refreshed every 30 seconds
  // and whenever the admin moves to another section (so a just-handled item disappears).
  useEffect(() => {
    if (!isAdmin) return;
    let stop = false;
    const tick = () =>
      adminApi
        .overview()
        .then((o) => {
          if (stop) return;
          setApiOk(true);
          setBadges({
            "/admin/users": { n: o.users.unverifiedDrivers, tone: "warning" },
            "/admin/bookings": { n: o.bookings.byStatus.PENDING ?? 0, tone: "warning" },
            "/admin/trips": { n: o.rides.live, tone: "success" },
          });
        })
        .catch(() => !stop && setApiOk(false));
    tick();
    const id = setInterval(tick, 30000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [isAdmin, pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.title = `${titleFor(pathname)} · TripLy admin`;
    return () => {
      document.title = "TripLy";
    };
  }, [pathname]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem("theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  };

  const logout = () => {
    authService.logout();
    navigate("/login");
  };

  if (!user || !isAdmin) return null;

  const sidebarTop = (
    <div className="flex h-16 shrink-0 items-center gap-2 border-b px-5">
      <Logo size="sm" to="/admin" label="Admin overview" />
      <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary">Admin</span>
    </div>
  );

  const sidebarBottom = (
    <div className="shrink-0 space-y-1 border-t p-3">
      <a
        href="/"
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <ExternalLink className="h-4 w-4" /> View public site
      </a>
      <div className="flex items-center gap-3 rounded-lg px-3 py-2">
        <Avatar name={user.name} className="h-8 w-8" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r bg-card lg:flex">
        {sidebarTop}
        <SidebarNav badges={badges} />
        {sidebarBottom}
      </aside>

      {/* Sidebar (phones and tablets) */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex w-72 flex-col p-0">
          <SheetTitle className="sr-only">Admin navigation</SheetTitle>
          {sidebarTop}
          <SidebarNav badges={badges} onNavigate={() => setMobileOpen(false)} />
          {sidebarBottom}
        </SheetContent>
      </Sheet>

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open admin menu">
            <Menu />
          </Button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
            <span className="hidden text-muted-foreground sm:inline">Admin</span>
            <span className="hidden text-muted-foreground/50 sm:inline">/</span>
            <span className="truncate font-semibold">{titleFor(pathname)}</span>
            {apiOk !== null && (
              <span
                className={cn(
                  "ml-3 hidden items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium lg:inline-flex",
                  apiOk ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive",
                )}
                title={apiOk ? "The API answered in the last 30 seconds" : "The API didn't answer; data may be out of date"}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", apiOk ? "bg-success" : "bg-destructive")} />
                {apiOk ? "API online" : "API unreachable"}
              </span>
            )}
          </nav>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden h-9 w-60 items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground transition-colors hover:border-primary/40 md:flex"
            title="Search users, rides and bookings"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span className="flex-1 truncate text-left">Search everything</span>
            <kbd className="rounded border bg-muted px-1.5 font-mono text-[10px]">Ctrl K</kbd>
          </button>
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setSearchOpen(true)} aria-label="Search">
            <Search />
          </Button>

          {isDemoAdmin && (
            <span
              className="hidden items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning xl:inline-flex"
              title="This public demo login can only change sample data"
            >
              <ShieldAlert className="h-3.5 w-3.5" /> Demo admin: sample data only
            </span>
          )}

          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
            {dark ? <Sun /> : <Moon />}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="rounded-full ring-offset-background focus-visible:ring-2 focus-visible:ring-ring" aria-label="Account menu">
                <Avatar name={user.name} className="h-9 w-9" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <p className="truncate text-sm font-semibold">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate("/admin/settings")}>
                <Settings className="mr-2 h-4 w-4" /> Settings
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => window.open("/", "_blank")}>
                <ExternalLink className="mr-2 h-4 w-4" /> View public site
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={logout} className="text-destructive focus:text-destructive">
                <LogOut className="mr-2 h-4 w-4" /> Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        {isDemoAdmin && (
          <div className="flex items-center gap-2 border-b border-warning/20 bg-warning/10 px-4 py-2 text-xs text-warning sm:px-6 lg:px-8 xl:hidden">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" /> Demo admin: changes only apply to sample data.
          </div>
        )}

        <main>
          <Outlet />
        </main>
      </div>

      <AdminSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
};

export default AdminLayout;
