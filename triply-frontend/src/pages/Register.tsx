import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Mail,
  Lock,
  User,
  Phone,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Search,
  Car,
  CheckCircle2,
  ImagePlus,
  Snowflake,
  Sun,
} from "lucide-react";
import { toast } from "sonner";

import { authService } from "@/services/authService";
import { userService } from "@/services/userService";
import Logo from "@/components/common/Logo";
import { AuthBrandPanel } from "./Login";
import { cn } from "@/lib/utils";

import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type FieldErrors = Partial<Record<"name" | "email" | "phone" | "password" | "vehicleModel" | "licensePlate" | "capacity", string>>;

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className="text-xs font-medium text-destructive">{message}</p> : null;

const roles = [
  { value: "PASSENGER", title: "Find rides", text: "Book seats as a passenger", icon: Search },
  { value: "DRIVER", title: "Offer rides", text: "Share your car as a driver", icon: Car },
] as const;

const Register = () => {
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    role: "PASSENGER",
    vehicleModel: "",
    licensePlate: "",
    capacity: "4",
    acAvailable: false,
    sunroofAvailable: false,
    imageUrl: "",
  });
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const navigate = useNavigate();

  const [showSuccessDialog, setShowSuccessDialog] = useState(false);

  const isDriver = form.role === "DRIVER";

  const update = (key: string, value: any) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key in errors) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const next: FieldErrors = {};
    if (!form.name.trim()) next.name = "Full name is required";
    if (!form.email.trim()) next.email = "Email is required";
    else if (!/^\S+@\S+\.\S+$/.test(form.email)) next.email = "Enter a valid email address";
    if (!form.phone.trim()) next.phone = "Phone number is required";
    else if (form.phone.replace(/\D/g, "").length < 10) next.phone = "Enter a valid phone number";
    if (!form.password) next.password = "Password is required";
    else if (form.password.length < 6) next.password = "Use at least 6 characters";
    if (isDriver) {
      if (!form.vehicleModel.trim()) next.vehicleModel = "Vehicle model is required";
      if (!form.licensePlate.trim()) next.licensePlate = "License plate is required";
      const cap = parseInt(form.capacity);
      if (!cap || cap < 1 || cap > 7) next.capacity = "Capacity must be between 1 and 7";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      toast.error("Please fix the highlighted fields");
      return;
    }
    setLoading(true);

    try {
      await authService.register({
        ...form,
        role: form.role as "PASSENGER" | "DRIVER",
        capacity: form.role === "DRIVER" ? parseInt(form.capacity) : undefined,
      });
      setLoading(false);

      // Ensure user is logged out so they have to log in manually
      authService.logout();

      setShowSuccessDialog(true);
    } catch (error: any) {
      setLoading(false);
      console.error("Registration error:", error);
      const errorMessage =
        typeof error.response?.data === "string"
          ? error.response.data
          : error.response?.data?.message || error.response?.data?.error || "Failed to create account. Please try again.";
      toast.error(errorMessage);
    }
  };

  const handleDialogClose = () => {
    setShowSuccessDialog(false);
    navigate("/login");
  };

  const passwordStrength = (() => {
    const p = form.password;
    if (!p) return 0;
    let s = 0;
    if (p.length >= 6) s++;
    if (p.length >= 10) s++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
    if (/\d/.test(p) || /[^A-Za-z0-9]/.test(p)) s++;
    return s;
  })();
  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong"][passwordStrength];
  const strengthColor = ["bg-muted", "bg-destructive", "bg-warning", "bg-info", "bg-success"][passwordStrength];

  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <div className="flex items-start justify-center px-4 py-10 sm:px-8 lg:items-center">
        <div className="w-full max-w-lg animate-fade-in">
          <Logo size="lg" className="mb-8 lg:hidden" />

          <div className="mb-8">
            <h1 className="font-display text-3xl font-bold text-foreground">Create your account</h1>
            <p className="mt-2 text-muted-foreground">It takes less than a minute. No credit card required.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Role picker */}
            <div className="space-y-2">
              <Label>I want to</Label>
              <div className="grid grid-cols-2 gap-3" role="radiogroup">
                {roles.map(({ value, title, text, icon: Icon }) => {
                  const selected = form.role === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => update("role", value)}
                      className={cn(
                        "relative flex flex-col gap-3 rounded-xl border-2 p-4 text-left transition-all",
                        selected
                          ? "border-primary bg-primary/5 shadow-glow"
                          : "border-border bg-card hover:border-muted-foreground/30",
                      )}
                    >
                      <div
                        className={cn(
                          "flex h-9 w-9 items-center justify-center rounded-lg",
                          selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-foreground">{title}</p>
                        <p className="text-xs text-muted-foreground">{text}</p>
                      </div>
                      {selected && <CheckCircle2 className="absolute right-3 top-3 h-5 w-5 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="name">Full name</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="name"
                  autoComplete="name"
                  placeholder="John Doe"
                  className={cn("h-11 pl-10", errors.name && "border-destructive")}
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                  aria-invalid={!!errors.name}
                />
              </div>
              <FieldError message={errors.name} />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className={cn("h-11 pl-10", errors.email && "border-destructive")}
                    value={form.email}
                    onChange={(e) => update("email", e.target.value)}
                    aria-invalid={!!errors.email}
                  />
                </div>
                <FieldError message={errors.email} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+91 98765 43210"
                    className={cn("h-11 pl-10", errors.phone && "border-destructive")}
                    value={form.phone}
                    onChange={(e) => update("phone", e.target.value)}
                    aria-invalid={!!errors.phone}
                  />
                </div>
                <FieldError message={errors.phone} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="At least 6 characters"
                  className={cn("h-11 pl-10 pr-11", errors.password && "border-destructive")}
                  value={form.password}
                  onChange={(e) => update("password", e.target.value)}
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
              {form.password && (
                <div className="flex items-center gap-3">
                  <div className="flex flex-1 gap-1">
                    {[1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className={cn("h-1 flex-1 rounded-full transition-colors", i <= passwordStrength ? strengthColor : "bg-muted")}
                      />
                    ))}
                  </div>
                  <span className="w-12 text-right text-xs text-muted-foreground">{strengthLabel}</span>
                </div>
              )}
              <FieldError message={errors.password} />
            </div>

            {/* Driver vehicle details, revealed smoothly */}
            <div
              className={cn(
                "grid transition-all duration-300 ease-out",
                isDriver ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
              )}
              aria-hidden={!isDriver}
            >
              <div className="overflow-hidden">
                <div className="space-y-5 rounded-xl border border-border bg-muted/40 p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    <Car className="h-4 w-4 text-primary" />
                    <p className="text-sm font-semibold text-foreground">Vehicle details</p>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="vehicleModel">Vehicle model</Label>
                      <Input
                        id="vehicleModel"
                        placeholder="Honda City"
                        className={cn(errors.vehicleModel && "border-destructive")}
                        value={form.vehicleModel}
                        onChange={(e) => update("vehicleModel", e.target.value)}
                        tabIndex={isDriver ? 0 : -1}
                      />
                      <FieldError message={errors.vehicleModel} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="licensePlate">License plate</Label>
                      <Input
                        id="licensePlate"
                        placeholder="MH 01 AB 1234"
                        className={cn("uppercase placeholder:normal-case", errors.licensePlate && "border-destructive")}
                        value={form.licensePlate}
                        onChange={(e) => update("licensePlate", e.target.value)}
                        tabIndex={isDriver ? 0 : -1}
                      />
                      <FieldError message={errors.licensePlate} />
                    </div>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="capacity">Seating capacity</Label>
                      <Input
                        id="capacity"
                        type="number"
                        min="1"
                        max="7"
                        className={cn(errors.capacity && "border-destructive")}
                        value={form.capacity}
                        onChange={(e) => update("capacity", e.target.value)}
                        tabIndex={isDriver ? 0 : -1}
                      />
                      <FieldError message={errors.capacity} />
                    </div>
                    <div className="space-y-2">
                      <Label>Amenities</Label>
                      <div className="flex h-10 items-center gap-5">
                        <label htmlFor="acAvailable" className="flex cursor-pointer items-center gap-2 text-sm">
                          <Checkbox
                            id="acAvailable"
                            checked={form.acAvailable}
                            onCheckedChange={(checked) => update("acAvailable", checked === true)}
                            tabIndex={isDriver ? 0 : -1}
                          />
                          <Snowflake className="h-3.5 w-3.5 text-info" /> AC
                        </label>
                        <label htmlFor="sunroofAvailable" className="flex cursor-pointer items-center gap-2 text-sm">
                          <Checkbox
                            id="sunroofAvailable"
                            checked={form.sunroofAvailable}
                            onCheckedChange={(checked) => update("sunroofAvailable", checked === true)}
                            tabIndex={isDriver ? 0 : -1}
                          />
                          <Sun className="h-3.5 w-3.5 text-warning" /> Sunroof
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>
                      Vehicle photo <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <label
                      htmlFor="imageUpload"
                      className="flex cursor-pointer items-center gap-4 rounded-xl border border-dashed border-input bg-card p-3 transition-colors hover:border-primary/50 hover:bg-primary/5"
                    >
                      {form.imageUrl ? (
                        <img src={form.imageUrl} alt="Vehicle" className="h-14 w-20 rounded-lg object-cover" />
                      ) : (
                        <div className="flex h-14 w-20 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                        </div>
                      )}
                      <div className="min-w-0 text-sm">
                        <p className="font-medium text-foreground">
                          {uploading ? "Uploading…" : form.imageUrl ? "Photo uploaded" : "Upload a photo"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {form.imageUrl ? "Click to replace" : "PNG or JPG, up to 10 MB"}
                        </p>
                      </div>
                      {form.imageUrl && <CheckCircle2 className="ml-auto h-5 w-5 shrink-0 text-success" />}
                      <input
                        id="imageUpload"
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        tabIndex={isDriver ? 0 : -1}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setUploading(true);
                            try {
                              const url = await userService.uploadImage(file);
                              update("imageUrl", url);
                              toast.success("Image uploaded!");
                            } catch (err) {
                              toast.error("Failed to upload image");
                            } finally {
                              setUploading(false);
                            }
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={loading || uploading}>
              {loading ? (
                <>
                  <Loader2 className="animate-spin" /> Creating account…
                </>
              ) : (
                <>
                  Create account <ArrowRight />
                </>
              )}
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              By creating an account you agree to ride respectfully and follow community guidelines.
            </p>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>

      <AuthBrandPanel
        title="Travel together. Spend less. Arrive happier."
        subtitle="Whether you're driving or riding, TripLy makes every intercity trip simpler."
      />

      <AlertDialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
        <AlertDialogContent>
          <AlertDialogHeader className="items-center text-center sm:text-center">
            <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-success/10">
              <CheckCircle2 className="h-7 w-7 text-success" />
            </div>
            <AlertDialogTitle>Account created</AlertDialogTitle>
            <AlertDialogDescription>
              Welcome to TripLy! Sign in with your new credentials to get started.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center">
            <AlertDialogAction onClick={handleDialogClose} className="w-full sm:w-auto">
              Continue to sign in
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Register;
