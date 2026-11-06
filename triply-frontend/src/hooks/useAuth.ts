import { useEffect, useState } from "react";
import { authService } from "@/services/authService";

/** Current user plus role flags; re-renders on login/logout. */
export const useAuth = () => {
  const [user, setUser] = useState(authService.currentUser);

  useEffect(() => authService.subscribe(setUser), []);

  const role = user?.role ?? "";
  return {
    user,
    isLoggedIn: !!user,
    isAdmin: role.includes("ADMIN"),
    isDriver: role === "ROLE_DRIVER" || role === "DRIVER",
    isPassenger: role === "ROLE_PASSENGER" || role === "PASSENGER",
  };
};
