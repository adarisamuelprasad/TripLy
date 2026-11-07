import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/** Brand mark + wordmark; swaps logo art for light/dark themes. */
const Logo = ({
  className,
  size = "md",
  to = "/",
  label = "TripLy home",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  to?: string;
  label?: string;
}) => {
  const img = size === "lg" ? "h-11 w-11" : size === "sm" ? "h-7 w-7" : "h-9 w-9";
  const text = size === "lg" ? "text-2xl" : size === "sm" ? "text-lg" : "text-xl";
  return (
    <Link to={to} className={cn("flex items-center gap-2.5", className)} aria-label={label}>
      <img src="/triplylogo-black.png" alt="" className={cn(img, "block object-contain dark:hidden")} />
      <img src="/triplylogo-white.png" alt="" className={cn(img, "hidden object-contain dark:block")} />
      <span className={cn("font-display font-extrabold tracking-tight text-foreground", text)}>TripLy</span>
    </Link>
  );
};

export default Logo;
