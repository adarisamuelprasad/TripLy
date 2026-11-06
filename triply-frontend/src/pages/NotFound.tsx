import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ArrowLeft, Home, MapPinOff, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden px-4 py-16">
      <div className="hero-glow pointer-events-none absolute inset-0" />
      <div className="bg-grid pointer-events-none absolute inset-0" />

      <div className="relative max-w-lg text-center animate-fade-in">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <MapPinOff className="h-8 w-8" />
        </div>
        <p className="font-display text-7xl font-extrabold gradient-text sm:text-8xl">404</p>
        <h1 className="mt-4 font-display text-2xl font-bold text-foreground sm:text-3xl">Looks like you took a wrong turn</h1>
        <p className="mt-3 text-muted-foreground">
          We couldn't find <code className="rounded bg-muted px-1.5 py-0.5 text-sm text-foreground">{location.pathname}</code>.
          The page may have moved or never existed.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link to="/">
              <Home /> Back to home
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/dashboard">
              <Search /> Find a ride
            </Link>
          </Button>
        </div>
        <button
          onClick={() => window.history.back()}
          className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Go back to the previous page
        </button>
      </div>
    </div>
  );
};

export default NotFound;
