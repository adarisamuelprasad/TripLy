import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, Lock, ArrowRight, Eye, EyeOff, Loader2, ShieldCheck, Wallet, Leaf, Shield, User, Car } from "lucide-react";
import { toast } from "sonner";
import { authService } from "@/services/authService";
import Logo from "@/components/common/Logo";
import { cn } from "@/lib/utils";

const valueProps = [
  { icon: ShieldCheck, title: "Verified drivers", text: "Every driver is rated and reviewed by real passengers." },
  { icon: Wallet, title: "Fair, upfront fares", text: "Per-seat pricing with no surge and no hidden fees." },
  { icon: Leaf, title: "Greener journeys", text: "Fill empty seats and cut emissions on every trip." },
];

/** Gradient brand panel shown beside the auth forms on large screens. */
export const AuthBrandPanel = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <div className="relative hidden overflow-hidden bg-gradient-brand p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
    <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
    <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-black/10 blur-3xl" />

    <div className="relative">
      <p className="text-sm font-semibold uppercase tracking-wider text-white/70">TripLy</p>
      <h2 className="mt-4 max-w-md font-display text-4xl font-extrabold leading-tight text-balance">{title}</h2>
      <p className="mt-4 max-w-md text-white/80">{subtitle}</p>
    </div>

    <ul className="relative space-y-5">
      {valueProps.map(({ icon: Icon, title: t, text }) => (
        <li key={t} className="flex gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <p className="font-semibold">{t}</p>
            <p className="text-sm text-white/75">{text}</p>
          </div>
        </li>
      ))}
    </ul>

    <div className="relative rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur">
      <p className="text-sm font-semibold text-white">How it works</p>
      <p className="mt-1.5 text-sm leading-relaxed text-white/85">
        Drivers post the seats they have free, passengers book and pay in the app, and everyone splits the cost of the trip.
      </p>
    </div>
  </div>
);

/** Public demo logins (seeded by the backend's DemoDataSeeder; their passwords can't be changed). */
const DEMO_PASSWORD = "Demo@1234";
const demoAccounts = [
  { label: "Passenger", email: "demo.passenger@triply.app", icon: User, hint: "Book & pay" },
  { label: "Driver", email: "demo.driver@triply.app", icon: Car, hint: "Accept & drive" },
  { label: "Admin", email: "demo.admin@triply.app", icon: Shield, hint: "Manage" },
];

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const handleLoginSuccess = () => {
    const user = authService.currentUser;
    if (!user) return;

    // Handle redirect after login
    const redirectPath = searchParams.get("redirect");
    const rideId = searchParams.get("rideId");

    if (redirectPath === "/post-ride") {
      navigate("/post-ride");
    } else if (redirectPath === "/book" && rideId) {
      // Redirect back to dashboard with booking intent
      navigate(`/dashboard?bookRide=${rideId}`);
    } else if (redirectPath && redirectPath.startsWith("/") && !redirectPath.startsWith("//")) {
      // Any other in-app page, e.g. /track/12
      navigate(redirectPath);
    } else if (user.role === "ROLE_ADMIN") {
      navigate("/admin");
    } else {
      navigate("/");
    }
  };

  const validate = () => {
    const next: typeof errors = {};
    if (!email.trim()) next.email = "Email is required";
    else if (!/^\S+@\S+\.\S+$/.test(email)) next.email = "Enter a valid email address";
    if (!password) next.password = "Password is required";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const signIn = async (loginEmail: string, loginPassword: string) => {
    setLoading(true);
    // Free hosting sleeps when idle; the first request can take up to a minute.
    const slow = setTimeout(() => toast.info("Waking up the server…", { description: "The free host sleeps when idle. This can take up to a minute." }), 4000);

    try {
      const user = await authService.login(loginEmail, loginPassword);
      toast.success(`Welcome back${user?.name ? `, ${user.name.split(" ")[0]}` : ""}!`);
      handleLoginSuccess();
    } catch (error: any) {
      console.error("Login error:", error);
      let errorMessage = "Invalid credentials. Please try again.";

      if (error.response?.data) {
        if (typeof error.response.data === "string") {
          errorMessage = error.response.data;
        } else if (typeof error.response.data?.message === "string") {
          errorMessage = error.response.data.message;
        } else if (typeof error.response.data?.error === "string") {
          errorMessage = error.response.data.error;
        }
      }

      toast.error(errorMessage);
    } finally {
      clearTimeout(slow);
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    await signIn(email, password);
  };

  const tryDemo = async (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setErrors({});
    await signIn(demoEmail, DEMO_PASSWORD);
  };

  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <div className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md animate-fade-in">
          <Logo size="lg" className="mb-8 lg:hidden" />

          <div className="mb-8">
            <h1 className="font-display text-3xl font-bold text-foreground">Welcome back</h1>
            <p className="mt-2 text-muted-foreground">Sign in to manage your rides and bookings.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className={cn("h-11 pl-10", errors.email && "border-destructive focus-visible:border-destructive")}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                  }}
                  aria-invalid={!!errors.email}
                />
              </div>
              {errors.email && <p className="text-xs font-medium text-destructive">{errors.email}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className={cn("h-11 pl-10 pr-11", errors.password && "border-destructive focus-visible:border-destructive")}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                  }}
                  aria-invalid={!!errors.password}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="text-xs font-medium text-destructive">{errors.password}</p>}
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="animate-spin" /> Signing in…
                </>
              ) : (
                <>
                  Sign in <ArrowRight />
                </>
              )}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            New to TripLy?{" "}
            <Link to="/register" className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </p>

          {/* Demo accounts */}
          <div className="mt-10">
            <div className="relative mb-4 text-center">
              <div className="absolute inset-x-0 top-1/2 border-t border-border" />
              <span className="relative bg-background px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Try the demo
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {demoAccounts.map(({ label, email: demoEmail, icon: Icon, hint }) => (
                <button
                  key={label}
                  type="button"
                  disabled={loading}
                  onClick={() => tryDemo(demoEmail)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-xl border border-border bg-card p-3 text-center shadow-sm transition-all hover:border-primary/40 hover:bg-primary/5",
                    email === demoEmail && "border-primary bg-primary/5",
                  )}
                  title={demoEmail}
                >
                  <Icon className="h-4 w-4 text-primary" />
                  <span className="text-xs font-semibold text-foreground">{label}</span>
                  <span className="text-[11px] text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              One click signs you in to a shared demo account. Password for all three: {DEMO_PASSWORD}
            </p>
          </div>
        </div>
      </div>

      <AuthBrandPanel
        title="Your next trip is someone's empty seat."
        subtitle="Share intercity rides across India: post the seats you have free, or book one."
      />
    </div>
  );
};

export default Login;
