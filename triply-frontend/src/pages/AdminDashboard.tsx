import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Users,
    Car,
    Calendar,
    Trash2,
    BadgeCheck,
    Ban,
    Star,
    Wallet,
    MoreHorizontal,
    Pencil,
    RefreshCw,
    Search,
    ShieldCheck,
    LayoutDashboard,
    BarChart3,
    UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { authService } from "@/services/authService";
import { adminService, User } from "@/services/adminService";
import { Ride } from "@/services/rideService";
import { Booking } from "@/services/bookingService";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import StatusBadge from "@/components/common/StatusBadge";
import EmptyState from "@/components/common/EmptyState";
import AnalyticsTab from "@/components/admin/AnalyticsTab";
import { cn } from "@/lib/utils";

type PendingAction = { kind: "block" | "delete"; user: User } | null;

const roleMeta: Record<string, { label: string; variant: "danger" | "brand" | "muted" }> = {
    ROLE_ADMIN: { label: "Admin", variant: "danger" },
    ROLE_DRIVER: { label: "Driver", variant: "brand" },
    ROLE_PASSENGER: { label: "Passenger", variant: "muted" },
};

const initials = (name?: string) =>
    (name || "?")
        .split(" ")
        .map((p) => p[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

const SearchBox = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => (
    <div className="relative w-full sm:w-72">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
);

const AdminDashboard = () => {
    const navigate = useNavigate();
    const [users, setUsers] = useState<User[]>([]);
    const [rides, setRides] = useState<Ride[]>([]);
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const [editingUser, setEditingUser] = useState<User | null>(null);
    const [savingUser, setSavingUser] = useState(false);
    const [pendingAction, setPendingAction] = useState<PendingAction>(null);
    const [activeTab, setActiveTab] = useState("users");

    const [userFilter, setUserFilter] = useState("ALL");
    const [userQuery, setUserQuery] = useState("");
    const [rideQuery, setRideQuery] = useState("");
    const [bookingQuery, setBookingQuery] = useState("");
    const [bookingStatus, setBookingStatus] = useState("ALL");

    useEffect(() => {
        // Check if user is admin
        if (!authService.isLoggedIn()) {
            toast.error("Please login to access admin panel");
            navigate("/login");
            return;
        }

        if (authService.currentUser?.role !== "ROLE_ADMIN") {
            toast.error("Access denied. Admin privileges required.");
            navigate("/dashboard");
            return;
        }

        fetchData();
    }, [navigate]);

    const fetchData = async () => {
        try {
            setIsRefreshing(true);
            const [usersData, ridesData, bookingsData] = await Promise.all([
                adminService.getAllUsers(),
                adminService.getAllRides(),
                adminService.getAllBookings(),
            ]);
            setUsers(usersData);
            setRides(ridesData);
            setBookings(bookingsData);
        } catch (error) {
            console.error("Failed to fetch admin data", error);
            toast.error("Failed to load dashboard data");
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    };

    const handleUpdateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingUser) return;

        setSavingUser(true);
        try {
            // Construct payload from form (using name/value from form elements)
            const target = e.target as typeof e.target & {
                name: { value: string };
                phone: { value: string };
                role: { value: string };
                vehicleModel?: { value: string };
                licensePlate?: { value: string };
                capacity?: { value: string };
            };

            await adminService.updateUser(editingUser.id, {
                name: target.name.value,
                phone: target.phone.value,
                role: target.role.value,
                vehicleModel: target.vehicleModel?.value,
                licensePlate: target.licensePlate?.value,
                capacity: target.capacity?.value ? parseInt(target.capacity.value) : undefined,
            });

            toast.success("User updated successfully");
            setEditingUser(null);
            fetchData();
        } catch (error) {
            toast.error("Failed to update user");
        } finally {
            setSavingUser(false);
        }
    };

    const handleVerifyDriver = async (userId: number) => {
        try {
            await adminService.verifyDriver(userId);
            toast.success("Driver verified successfully");
            fetchData(); // Refresh data
        } catch (error) {
            toast.error("Failed to verify driver");
        }
    };

    const handleBlockUser = async (user: User) => {
        const action = user.blocked ? "unblock" : "block";
        try {
            await adminService.blockUser(user.id, !user.blocked);
            toast.success(`User ${action}ed successfully`);
            fetchData();
        } catch (error) {
            toast.error(`Failed to ${action} user`);
        }
    };

    const handleDeleteUser = async (userId: number) => {
        try {
            await adminService.deleteUser(userId);
            toast.success("User deleted successfully");
            fetchData();
        } catch (error) {
            toast.error("Failed to delete user");
        }
    };

    const confirmPendingAction = () => {
        if (!pendingAction) return;
        if (pendingAction.kind === "block") handleBlockUser(pendingAction.user);
        else handleDeleteUser(pendingAction.user.id);
        setPendingAction(null);
    };

    const totalRevenue = bookings
        .filter((b) => b.status === "CONFIRMED")
        .reduce((acc, b) => {
            const fare = (b.ride as any)?.farePerSeat || 0;
            return acc + b.seatsBooked * fare;
        }, 0);

    const filteredUsers = useMemo(() => {
        const q = userQuery.trim().toLowerCase();
        return users.filter((user) => {
            if (userFilter !== "ALL" && user.role !== userFilter) return false;
            if (!q) return true;
            return [user.name, user.email, user.phone, String(user.id)].some((v) => v?.toLowerCase().includes(q));
        });
    }, [users, userFilter, userQuery]);

    const filteredRides = useMemo(() => {
        const q = rideQuery.trim().toLowerCase();
        if (!q) return rides;
        return rides.filter((r) =>
            [r.source, r.destination, r.driver?.name, String(r.id)].some((v) => v?.toLowerCase().includes(q)),
        );
    }, [rides, rideQuery]);

    const bookingStatuses = useMemo(
        () => Array.from(new Set(bookings.map((b) => b.status).filter(Boolean))),
        [bookings],
    );

    const filteredBookings = useMemo(() => {
        const q = bookingQuery.trim().toLowerCase();
        return bookings.filter((b) => {
            if (bookingStatus !== "ALL" && b.status !== bookingStatus) return false;
            if (!q) return true;
            return [b.passenger?.name, b.ride?.source, b.ride?.destination, String(b.id)].some((v) =>
                v?.toLowerCase().includes(q),
            );
        });
    }, [bookings, bookingQuery, bookingStatus]);

    const pendingDrivers = users.filter((u) => u.role === "ROLE_DRIVER" && !u.driverVerified).length;

    const stats = [
        { title: "Total revenue", value: `₹${totalRevenue.toLocaleString("en-IN")}`, icon: Wallet, tone: "success" as const, hint: "From confirmed bookings" },
        { title: "Total users", value: users.length.toLocaleString(), icon: Users, tone: "primary" as const, hint: pendingDrivers ? `${pendingDrivers} driver${pendingDrivers > 1 ? "s" : ""} awaiting verification` : "All drivers verified" },
        { title: "Rides", value: rides.length.toLocaleString(), icon: Car, tone: "info" as const, hint: "Posted on the platform" },
        { title: "Bookings", value: bookings.length.toLocaleString(), icon: Calendar, tone: "secondary" as const, hint: `${bookings.filter((b) => b.status === "PENDING").length} pending` },
    ];

    const tabCount = (n: number) => (
        <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground group-data-[state=active]:bg-primary/10 group-data-[state=active]:text-primary">
            {n}
        </span>
    );

    return (
        <div className="page-container py-8 sm:py-10">
            <PageHeader
                icon={LayoutDashboard}
                eyebrow="Admin console"
                title="Platform overview"
                description="Manage users, monitor rides and bookings, and track platform health."
                actions={
                    <Button variant="outline" onClick={fetchData} disabled={isRefreshing}>
                        <RefreshCw className={cn(isRefreshing && "animate-spin")} /> Refresh
                    </Button>
                }
            />

            {/* KPI row */}
            <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {isLoading
                    ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[120px] rounded-xl" />)
                    : stats.map((stat) => (
                        <StatCard key={stat.title} label={stat.title} value={stat.value} icon={stat.icon} tone={stat.tone} hint={stat.hint} />
                    ))}
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
                <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                    <TabsList className="h-auto w-max gap-1 p-1">
                        <TabsTrigger value="users" className="group gap-1.5 px-3 py-2">
                            <Users className="h-4 w-4" /> Users {tabCount(users.length)}
                        </TabsTrigger>
                        <TabsTrigger value="rides" className="group gap-1.5 px-3 py-2">
                            <Car className="h-4 w-4" /> Rides {tabCount(rides.length)}
                        </TabsTrigger>
                        <TabsTrigger value="bookings" className="group gap-1.5 px-3 py-2">
                            <Calendar className="h-4 w-4" /> Bookings {tabCount(bookings.length)}
                        </TabsTrigger>
                        <TabsTrigger value="analytics" className="gap-1.5 px-3 py-2">
                            <BarChart3 className="h-4 w-4" /> Analytics
                        </TabsTrigger>
                    </TabsList>
                </div>

                {/* Users */}
                <TabsContent value="users" className="mt-0">
                    <div className="surface overflow-hidden">
                        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                            <SearchBox value={userQuery} onChange={setUserQuery} placeholder="Search name, email or phone" />
                            <Select value={userFilter} onValueChange={setUserFilter}>
                                <SelectTrigger className="sm:w-44">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="ALL">All roles</SelectItem>
                                    <SelectItem value="ROLE_PASSENGER">Passengers</SelectItem>
                                    <SelectItem value="ROLE_DRIVER">Drivers</SelectItem>
                                    <SelectItem value="ROLE_ADMIN">Admins</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {isLoading ? (
                            <div className="space-y-3 p-4">
                                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
                            </div>
                        ) : filteredUsers.length === 0 ? (
                            <EmptyState className="m-4 border-0" icon={Users} title="No users found" description="Try a different search or role filter." />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                                        <TableHead className="pl-4">User</TableHead>
                                        <TableHead className="hidden md:table-cell">Phone</TableHead>
                                        <TableHead>Role</TableHead>
                                        <TableHead className="hidden sm:table-cell">Status</TableHead>
                                        <TableHead className="w-12 pr-4 text-right">
                                            <span className="sr-only">Actions</span>
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredUsers.map((user) => {
                                        const meta = roleMeta[user.role] ?? { label: user.role, variant: "muted" as const };
                                        const isDriver = user.role === "ROLE_DRIVER";
                                        return (
                                            <TableRow key={user.id} className={cn(user.blocked && "opacity-60")}>
                                                <TableCell className="pl-4">
                                                    <div className="flex items-center gap-3">
                                                        <Avatar className="h-9 w-9">
                                                            <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                                                                {initials(user.name)}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <div className="min-w-0">
                                                            <p className="truncate font-medium text-foreground">{user.name}</p>
                                                            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{user.phone || "—"}</TableCell>
                                                <TableCell>
                                                    <Badge variant={meta.variant}>{meta.label}</Badge>
                                                </TableCell>
                                                <TableCell className="hidden sm:table-cell">
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {user.blocked && <Badge variant="danger">Blocked</Badge>}
                                                        {isDriver &&
                                                            (user.driverVerified ? (
                                                                <Badge variant="success">
                                                                    <BadgeCheck className="h-3 w-3" /> Verified
                                                                </Badge>
                                                            ) : (
                                                                <Badge variant="warning">Unverified</Badge>
                                                            ))}
                                                        {!user.blocked && !isDriver && <Badge variant="muted">Active</Badge>}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="pr-4 text-right">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${user.name}`}>
                                                                <MoreHorizontal />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="w-48">
                                                            <DropdownMenuLabel className="truncate text-xs text-muted-foreground">#{user.id} · {user.name}</DropdownMenuLabel>
                                                            <DropdownMenuSeparator />
                                                            {isDriver && !user.driverVerified && (
                                                                <DropdownMenuItem onClick={() => handleVerifyDriver(user.id)}>
                                                                    <UserCheck className="mr-2 h-4 w-4 text-success" /> Verify driver
                                                                </DropdownMenuItem>
                                                            )}
                                                            <DropdownMenuItem onClick={() => setEditingUser(user)}>
                                                                <Pencil className="mr-2 h-4 w-4" /> Edit details
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => setPendingAction({ kind: "block", user })}>
                                                                {user.blocked ? (
                                                                    <>
                                                                        <ShieldCheck className="mr-2 h-4 w-4" /> Unblock user
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <Ban className="mr-2 h-4 w-4" /> Block user
                                                                    </>
                                                                )}
                                                            </DropdownMenuItem>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                onClick={() => setPendingAction({ kind: "delete", user })}
                                                                className="text-destructive focus:text-destructive"
                                                            >
                                                                <Trash2 className="mr-2 h-4 w-4" /> Delete user
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                </TabsContent>

                {/* Rides */}
                <TabsContent value="rides" className="mt-0">
                    <div className="surface overflow-hidden">
                        <div className="border-b border-border p-4">
                            <SearchBox value={rideQuery} onChange={setRideQuery} placeholder="Search city, driver or ride ID" />
                        </div>
                        {isLoading ? (
                            <div className="space-y-3 p-4">
                                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
                            </div>
                        ) : filteredRides.length === 0 ? (
                            <EmptyState className="m-4 border-0" icon={Car} title="No rides found" description={rides.length ? "Try a different search." : "No rides have been posted yet."} />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                                        <TableHead className="pl-4">Route</TableHead>
                                        <TableHead className="hidden md:table-cell">Driver</TableHead>
                                        <TableHead className="hidden sm:table-cell">Departure</TableHead>
                                        <TableHead className="text-right">Fare</TableHead>
                                        <TableHead className="pr-4 text-right">Seats left</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredRides.map((ride) => (
                                        <TableRow key={ride.id}>
                                            <TableCell className="pl-4">
                                                <p className="font-medium text-foreground">
                                                    {ride.source} <span className="text-muted-foreground">→</span> {ride.destination}
                                                </p>
                                                <p className="text-xs text-muted-foreground">Ride #{ride.id}</p>
                                            </TableCell>
                                            <TableCell className="hidden text-sm md:table-cell">{ride.driver?.name || "Unknown"}</TableCell>
                                            <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground sm:table-cell">
                                                {new Date(ride.departureTime).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                                            </TableCell>
                                            <TableCell className="text-right font-semibold">₹{ride.farePerSeat}</TableCell>
                                            <TableCell className="pr-4 text-right">
                                                <Badge variant={ride.availableSeats > 0 ? "muted" : "danger"}>{ride.availableSeats}</Badge>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                </TabsContent>

                {/* Bookings */}
                <TabsContent value="bookings" className="mt-0">
                    <div className="surface overflow-hidden">
                        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                            <SearchBox value={bookingQuery} onChange={setBookingQuery} placeholder="Search passenger, city or booking ID" />
                            <Select value={bookingStatus} onValueChange={setBookingStatus}>
                                <SelectTrigger className="sm:w-44">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="ALL">All statuses</SelectItem>
                                    {bookingStatuses.map((s) => (
                                        <SelectItem key={s} value={s}>
                                            {s.charAt(0) + s.slice(1).toLowerCase()}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        {isLoading ? (
                            <div className="space-y-3 p-4">
                                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
                            </div>
                        ) : filteredBookings.length === 0 ? (
                            <EmptyState className="m-4 border-0" icon={Calendar} title="No bookings found" description={bookings.length ? "Try a different search or status." : "No bookings have been made yet."} />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                                        <TableHead className="pl-4">Passenger</TableHead>
                                        <TableHead className="hidden md:table-cell">Ride</TableHead>
                                        <TableHead className="text-center">Seats</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="pr-4 text-right">Rating</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredBookings.map((booking) => {
                                        // Find review for this booking (passenger + ride)
                                        const rideReviews = (booking.ride as any)?.reviews || [];
                                        const userReview = rideReviews.find((r: any) => r.reviewer?.id === booking.passenger?.id);

                                        return (
                                            <TableRow key={booking.id}>
                                                <TableCell className="pl-4">
                                                    <p className="font-medium text-foreground">{booking.passenger?.name || "Unknown"}</p>
                                                    <p className="text-xs text-muted-foreground">Booking #{booking.id}</p>
                                                </TableCell>
                                                <TableCell className="hidden text-sm md:table-cell">
                                                    {booking.ride ? `${booking.ride.source} → ${booking.ride.destination}` : "Unknown"}
                                                </TableCell>
                                                <TableCell className="text-center">{booking.seatsBooked}</TableCell>
                                                <TableCell>
                                                    <StatusBadge status={booking.status} />
                                                </TableCell>
                                                <TableCell className="pr-4 text-right">
                                                    {userReview ? (
                                                        <span className="inline-flex items-center gap-1 font-medium text-warning">
                                                            {userReview.rating}
                                                            <Star className="h-3.5 w-3.5 fill-current" />
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-muted-foreground">—</span>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="analytics" className="mt-0">
                    <AnalyticsTab users={users} rides={rides} bookings={bookings} />
                </TabsContent>
            </Tabs>

            {/* Edit user */}
            <Dialog open={!!editingUser} onOpenChange={(open) => !open && setEditingUser(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Edit user</DialogTitle>
                        <DialogDescription>Update profile details for {editingUser?.email}.</DialogDescription>
                    </DialogHeader>
                    {editingUser && (
                        <form onSubmit={handleUpdateUser} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="edit-name">Name</Label>
                                <Input id="edit-name" name="name" defaultValue={editingUser.name} required />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="edit-phone">Phone</Label>
                                <Input id="edit-phone" name="phone" defaultValue={editingUser.phone} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="edit-role">Role</Label>
                                <select
                                    id="edit-role"
                                    name="role"
                                    className="flex h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground shadow-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15"
                                    defaultValue={editingUser.role}
                                >
                                    <option value="ROLE_PASSENGER">Passenger</option>
                                    <option value="ROLE_DRIVER">Driver</option>
                                    <option value="ROLE_ADMIN">Admin</option>
                                </select>
                            </div>

                            {editingUser.role === "ROLE_DRIVER" && (
                                <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
                                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Vehicle</p>
                                    <div className="space-y-2">
                                        <Label htmlFor="edit-model">Vehicle model</Label>
                                        <Input id="edit-model" name="vehicleModel" defaultValue={editingUser.vehicleModel} />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-2">
                                            <Label htmlFor="edit-plate">License plate</Label>
                                            <Input id="edit-plate" name="licensePlate" defaultValue={editingUser.licensePlate} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="edit-capacity">Capacity</Label>
                                            <Input id="edit-capacity" name="capacity" type="number" min={1} defaultValue={editingUser.capacity} />
                                        </div>
                                    </div>
                                </div>
                            )}

                            <DialogFooter className="gap-2 pt-2">
                                <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={savingUser}>
                                    {savingUser ? "Saving…" : "Save changes"}
                                </Button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Block / delete confirmation */}
            <AlertDialog open={!!pendingAction} onOpenChange={(open) => !open && setPendingAction(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {pendingAction?.kind === "delete"
                                ? `Delete ${pendingAction.user.name}?`
                                : pendingAction?.user.blocked
                                    ? `Unblock ${pendingAction?.user.name}?`
                                    : `Block ${pendingAction?.user.name}?`}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {pendingAction?.kind === "delete"
                                ? "This permanently removes the account and can't be undone."
                                : pendingAction?.user.blocked
                                    ? "They'll be able to sign in and use TripLy again."
                                    : "They won't be able to sign in until you unblock them."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmPendingAction}
                            className={cn(
                                (pendingAction?.kind === "delete" || !pendingAction?.user.blocked) &&
                                "bg-destructive text-destructive-foreground hover:bg-destructive/90",
                            )}
                        >
                            {pendingAction?.kind === "delete" ? "Delete user" : pendingAction?.user.blocked ? "Unblock" : "Block user"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default AdminDashboard;
