import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Menu,
  Sun,
  Moon,
  User as UserIcon,
  Lock,
  Bell,
  Wallet,
  LogOut,
  Home,
  Search,
  PlusCircle,
  Ticket,
  History,
  Inbox,
  LayoutDashboard,
  Receipt,
  BellOff,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { authService } from "../services/authService";
import { useWebSockets } from "@/hooks/useWebSockets";
import { useAuth } from "@/hooks/useAuth";
import Logo from "@/components/common/Logo";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: React.ElementType;
}

const roleLabel = (role?: string) => {
  if (!role) return "";
  if (role.includes("ADMIN")) return "Admin";
  if (role.includes("DRIVER")) return "Driver";
  return "Passenger";
};

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAdmin, isDriver, isPassenger } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Initialize WebSockets for real-time notifications
  useWebSockets();
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);
  const [passData, setPassData] = useState({ oldPassword: "", newPassword: "", confirmPassword: "" });
  const [savingPassword, setSavingPassword] = useState(false);
  const [notifications, setNotifications] = useState<{ message: string; type: string; timestamp: number; data?: any }[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const handleNotification = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setNotifications((prev) => [detail, ...prev].slice(0, 15));
      setUnreadCount((prev) => prev + 1);
    };

    window.addEventListener("triply_notification", handleNotification);
    return () => window.removeEventListener("triply_notification", handleNotification);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the mobile drawer whenever the route changes
  useEffect(() => setMobileMenuOpen(false), [location.pathname]);

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassData({ ...passData, [e.target.name]: e.target.value });
  };

  const submitPasswordChange = async () => {
    if (!passData.oldPassword || !passData.newPassword || !passData.confirmPassword) {
      toast.error("All fields are required");
      return;
    }
    if (passData.newPassword !== passData.confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    if (passData.newPassword.length < 8) {
      toast.error("Use at least 8 characters");
      return;
    }

    setSavingPassword(true);
    try {
      await authService.updatePassword({
        oldPassword: passData.oldPassword,
        newPassword: passData.newPassword,
      });
      toast.success("Password updated successfully");
      setIsPasswordModalOpen(false);
      setPassData({ oldPassword: "", newPassword: "", confirmPassword: "" });
    } catch (error: any) {
      // The server answers in plain text ("Incorrect old password") or JSON ({ message: "Demo accounts can't…" }).
      const data = error.response?.data;
      toast.error(typeof data === "string" ? data : data?.message || "Failed to update password");
    } finally {
      setSavingPassword(false);
    }
  };

  const toggleTheme = () => {
    const newTheme = theme === "dark" ? "light" : "dark";
    setTheme(newTheme);
    localStorage.setItem("theme", newTheme);
    document.documentElement.classList.toggle("dark", newTheme === "dark");
  };

  const handleLogout = () => {
    authService.logout();
    setMobileMenuOpen(false);
    setIsLogoutDialogOpen(false);
    window.location.href = "/";
  };

  const isActive = (path: string) => location.pathname === path;

  const navItems: NavItem[] = isAdmin
    ? [{ to: "/admin", label: "Admin", icon: LayoutDashboard }]
    : [
        { to: "/", label: "Home", icon: Home },
        { to: "/dashboard", label: "Find rides", icon: Search },
        ...(isPassenger ? [{ to: "/my-bookings", label: "My bookings", icon: Ticket }] : []),
        { to: "/post-ride", label: "Offer a ride", icon: PlusCircle },
        ...(isDriver
          ? [
              { to: "/requests", label: "Requests", icon: Inbox },
              { to: "/ride-history", label: "My rides", icon: History },
            ]
          : []),
      ];

  const ThemeIcon = theme === "dark" ? Sun : Moon;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 border-b transition-all duration-300",
        scrolled
          ? "border-border bg-background/80 shadow-soft backdrop-blur-xl"
          : "border-transparent bg-background/60 backdrop-blur-md",
      )}
    >
      <nav className="page-container flex h-16 items-center justify-between gap-4">
        <Logo />

        {/* Desktop navigation */}
        <div className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "relative rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive(item.to)
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-full text-muted-foreground hover:text-foreground"
            aria-label="Toggle theme"
          >
            <ThemeIcon className="h-[18px] w-[18px]" />
          </Button>

          {user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative h-9 w-9 rounded-full text-muted-foreground hover:text-foreground"
                  onClick={() => setUnreadCount(0)}
                  aria-label="Notifications"
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-bold text-white ring-2 ring-background">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-80 p-0" align="end">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <p className="text-sm font-semibold">Notifications</p>
                  {notifications.length > 0 && (
                    <button
                      className="text-xs font-medium text-primary hover:underline"
                      onClick={() => setNotifications([])}
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <ScrollArea className="max-h-80">
                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                      <BellOff className="h-6 w-6 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">You're all caught up</p>
                    </div>
                  ) : (
                    notifications.map((n, i) => (
                      <div
                        key={i}
                        className={cn(
                          "border-b border-border/60 px-4 py-3 last:border-0 hover:bg-muted/50",
                          n.type?.startsWith("TRIP_") && n.data?.rideId && "cursor-pointer",
                        )}
                        onClick={() => {
                          if (n.type?.startsWith("TRIP_") && n.data?.rideId) navigate(`/track/${n.data.rideId}`);
                        }}
                      >
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                            {n.type?.replace(/_/g, " ")}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(n.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        {n.type === "ANNOUNCEMENT" && n.data?.title && (
                          <p className="text-sm font-semibold text-foreground">{n.data.title}</p>
                        )}
                        <p className="text-sm text-foreground">{n.message}</p>
                      </div>
                    ))
                  )}
                </ScrollArea>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="ml-1 hidden items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3 shadow-sm transition-colors hover:bg-muted sm:flex"
                  aria-label="Account menu"
                >
                  <Avatar className="h-7 w-7">
                    <AvatarImage
                      src={`https://api.dicebear.com/9.x/initials/svg?seed=${user.name || "User"}`}
                      alt={user.name || "User"}
                    />
                    <AvatarFallback>{(user.name || "U").charAt(0)}</AvatarFallback>
                  </Avatar>
                  <span className="max-w-[120px] truncate text-sm font-medium">{user.name?.split(" ")[0]}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-60" align="end">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{user.name || "User"}</p>
                      <Badge variant="brand" className="text-[10px]">
                        {roleLabel(user.role)}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{user.email || "No email"}</p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/profile">
                    <UserIcon className="mr-2 h-4 w-4" /> My profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/payment-reports">
                    <Wallet className="mr-2 h-4 w-4" /> Wallet & reports
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/history">
                    <Receipt className="mr-2 h-4 w-4" /> Payment history
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setIsPasswordModalOpen(true)}>
                  <Lock className="mr-2 h-4 w-4" /> Change password
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setIsLogoutDialogOpen(true)}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Button asChild variant="ghost" size="sm">
                <Link to="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/register">Get started</Link>
              </Button>
            </div>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 lg:hidden"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
        </div>
      </nav>

      {/* Mobile drawer */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="right" className="flex w-[300px] flex-col p-0 sm:w-[340px]">
          <SheetHeader className="border-b border-border p-5 text-left">
            <SheetTitle asChild>
              <div>
                <Logo size="sm" />
              </div>
            </SheetTitle>
          </SheetHeader>

          {user && (
            <div className="flex items-center gap-3 border-b border-border p-5">
              <Avatar className="h-10 w-10">
                <AvatarImage src={`https://api.dicebear.com/9.x/initials/svg?seed=${user.name || "User"}`} />
                <AvatarFallback>{(user.name || "U").charAt(0)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>
          )}

          <div className="flex-1 space-y-1 overflow-y-auto p-3">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive(item.to) ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted",
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            ))}
            {user && (
              <>
                <div className="my-2 border-t border-border" />
                {[
                  { to: "/profile", label: "My profile", icon: UserIcon },
                  { to: "/payment-reports", label: "Wallet & reports", icon: Wallet },
                  { to: "/history", label: "Payment history", icon: Receipt },
                ].map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      isActive(item.to) ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted",
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                ))}
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setIsPasswordModalOpen(true);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                  <Lock className="h-4 w-4" /> Change password
                </button>
              </>
            )}
          </div>

          <div className="border-t border-border p-4">
            {user ? (
              <Button
                variant="outline"
                className="w-full text-destructive hover:text-destructive"
                onClick={() => setIsLogoutDialogOpen(true)}
              >
                <LogOut /> Log out
              </Button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button asChild variant="outline">
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button asChild>
                  <Link to="/register">Get started</Link>
                </Button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={isPasswordModalOpen} onOpenChange={setIsPasswordModalOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>Enter your current password, then choose a new one.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            {[
              { id: "oldPassword", label: "Current password" },
              { id: "newPassword", label: "New password" },
              { id: "confirmPassword", label: "Confirm new password" },
            ].map((f) => (
              <div key={f.id} className="space-y-2">
                <Label htmlFor={f.id}>{f.label}</Label>
                <Input
                  id={f.id}
                  name={f.id}
                  type="password"
                  autoComplete={f.id === "oldPassword" ? "current-password" : "new-password"}
                  value={passData[f.id as keyof typeof passData]}
                  onChange={handlePasswordChange}
                />
              </div>
            ))}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsPasswordModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitPasswordChange} disabled={savingPassword}>
              {savingPassword ? "Saving…" : "Update password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isLogoutDialogOpen} onOpenChange={setIsLogoutDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Log out of TripLy?</AlertDialogTitle>
            <AlertDialogDescription>You'll need to sign in again to manage your rides and bookings.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleLogout} className="bg-destructive hover:bg-destructive/90">
              Log out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  );
};

export default Navbar;
