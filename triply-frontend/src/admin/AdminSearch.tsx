import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Car, Ticket, User } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { adminApi, AdminBooking, AdminRide, AdminUser } from "./adminApi";
import { ADMIN_NAV } from "./AdminLayout";
import { day } from "./kit";

/** Ctrl+K: jump to any section, user, ride or booking. */
const AdminSearch = ({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) => {
  const navigate = useNavigate();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [rides, setRides] = useState<AdminRide[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);

  useEffect(() => {
    if (!open) return;
    Promise.allSettled([adminApi.users(), adminApi.rides(), adminApi.bookings()]).then(([u, r, b]) => {
      if (u.status === "fulfilled") setUsers(u.value);
      if (r.status === "fulfilled") setRides([...r.value].sort((a, z) => z.departureTime.localeCompare(a.departureTime)));
      if (b.status === "fulfilled") setBookings([...b.value].sort((a, z) => z.id - a.id));
    });
  }, [open]);

  const go = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search users, rides, bookings or a section…" />
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
        <CommandGroup heading="Go to">
          {ADMIN_NAV.flatMap((g) => g.items).map((i) => (
            <CommandItem key={i.to} value={`section ${i.label}`} onSelect={() => go(i.to)}>
              <i.icon className="mr-2 h-4 w-4" /> {i.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Users">
          {users.slice(0, 50).map((u) => (
            <CommandItem key={u.id} value={`user ${u.name} ${u.email} ${u.phone ?? ""} ${u.id}`} onSelect={() => go(`/admin/users?open=${u.id}`)}>
              <User className="mr-2 h-4 w-4" />
              <span className="flex-1 truncate">{u.name}</span>
              <span className="truncate text-xs text-muted-foreground">{u.email}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Rides">
          {rides.slice(0, 40).map((r) => (
            <CommandItem
              key={r.id}
              value={`ride ${r.id} ${r.source} ${r.destination} ${r.driver?.name ?? ""}`}
              onSelect={() => go(`/admin/rides?open=${r.id}`)}
            >
              <Car className="mr-2 h-4 w-4" />
              <span className="flex-1 truncate">
                {r.source} to {r.destination}
              </span>
              <span className="text-xs text-muted-foreground">{day(r.departureTime)}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Bookings">
          {bookings.slice(0, 40).map((b) => (
            <CommandItem
              key={b.id}
              value={`booking ${b.id} #${b.id} ${b.passenger?.name ?? ""} ${b.ride?.source ?? ""} ${b.ride?.destination ?? ""}`}
              onSelect={() => go(`/admin/bookings?open=${b.id}`)}
            >
              <Ticket className="mr-2 h-4 w-4" />
              <span className="flex-1 truncate">
                #{b.id} {b.passenger?.name}
              </span>
              <span className="text-xs text-muted-foreground">{b.status}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
};

export default AdminSearch;
