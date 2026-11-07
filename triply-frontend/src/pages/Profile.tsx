import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
    User,
    Mail,
    Phone,
    Car,
    Plus,
    Save,
    Edit2,
    Trash2,
    X,
    Star,
    MessageSquare,
    ShieldCheck,
    Loader2,
    ImagePlus,
    Snowflake,
    Sun,
    Users,
    Wallet,
    Receipt,
} from "lucide-react";
import { toast } from "sonner";
import { authService } from "@/services/authService";
import { userService } from "@/services/userService";
import StatCard from "@/components/common/StatCard";
import EmptyState from "@/components/common/EmptyState";

const emptyVehicleForm = {
    id: null as number | null,
    model: "",
    plateNumber: "",
    capacity: "4",
    acAvailable: false,
    sunroofAvailable: false,
    imageUrl: "",
    extraImages: [] as string[],
};

const roleLabel = (role?: string) => {
    if (!role) return "Member";
    if (role.includes("ADMIN")) return "Admin";
    if (role.includes("DRIVER")) return "Driver";
    return "Passenger";
};

const Profile = () => {
    const [user, setUser] = useState<any>(null);
    const [vehicles, setVehicles] = useState<any[]>([]);
    const [isEditing, setIsEditing] = useState(false);
    const [loading, setLoading] = useState(false);
    const [uploadingMain, setUploadingMain] = useState(false);
    const [uploadingExtra, setUploadingExtra] = useState(false);
    const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

    // Profile Form State
    const [profileForm, setProfileForm] = useState({
        name: "",
        phone: ""
    });

    // New Vehicle Form State
    const [vehicleForm, setVehicleForm] = useState<typeof emptyVehicleForm>(emptyVehicleForm);
    const [isAddVehicleOpen, setIsAddVehicleOpen] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const isDriver = user?.role === 'DRIVER' || user?.role === 'ROLE_DRIVER';

    const loadData = async () => {
        const currentUser = authService.currentUser;
        if (currentUser) {
            setUser(currentUser);
            setProfileForm({
                name: currentUser.name,
                phone: currentUser.phone || ""
            });

            // If driver, load vehicles
            if (currentUser.role === 'DRIVER' || currentUser.role === 'ROLE_DRIVER') {
                try {
                    const vData = await userService.getVehicles();
                    setVehicles(vData);
                } catch (error) {
                    console.error("Failed to load vehicles", error);
                }
            }
        }
    };

    const handleUpdateProfile = async () => {
        if (!profileForm.name.trim()) {
            toast.error("Name cannot be empty");
            return;
        }
        try {
            setLoading(true);
            await userService.updateProfile(profileForm);
            // Update local storage/auth service
            const updatedUser = { ...user, ...profileForm };
            localStorage.setItem('triply_user', JSON.stringify(updatedUser));
            authService.currentUser = updatedUser;
            authService.notify();

            setUser(updatedUser);
            setIsEditing(false);
            toast.success("Profile updated successfully");
        } catch (error) {
            toast.error("Failed to update profile");
        } finally {
            setLoading(false);
        }
    };

    const handleAddVehicle = async () => {
        if (!vehicleForm.model.trim() || !vehicleForm.plateNumber.trim()) {
            toast.error("Vehicle model and license plate are required");
            return;
        }
        try {
            setLoading(true);
            const payload = {
                ...vehicleForm,
                capacity: parseInt(vehicleForm.capacity) || 4
            };

            if (vehicleForm.id) {
                await userService.updateVehicle(vehicleForm.id, payload);
                toast.success("Vehicle updated successfully");
            } else {
                await userService.addVehicle(payload);
                toast.success("Vehicle added successfully");
            }

            setIsAddVehicleOpen(false);
            setVehicleForm(emptyVehicleForm);
            const vData = await userService.getVehicles();
            setVehicles(vData);
        } catch (error) {
            toast.error(vehicleForm.id ? "Failed to update vehicle" : "Failed to add vehicle");
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteVehicle = async (id: number) => {
        try {
            setLoading(true);
            await userService.deleteVehicle(id);
            toast.success("Vehicle deleted successfully");
            const vData = await userService.getVehicles();
            setVehicles(vData);
        } catch (error) {
            console.error(error);
            toast.error("Failed to delete vehicle");
        } finally {
            setLoading(false);
            setPendingDeleteId(null);
        }
    };

    const openEditVehicle = (v: any) => {
        setVehicleForm({
            id: v.id,
            model: v.model,
            plateNumber: v.plateNumber,
            capacity: v.capacity.toString(),
            acAvailable: v.acAvailable,
            sunroofAvailable: v.sunroofAvailable,
            imageUrl: v.imageUrl,
            extraImages: v.extraImages || []
        });
        setIsAddVehicleOpen(true);
    };

    if (!user) {
        return (
            <div className="page-container py-8 sm:py-10">
                <Skeleton className="h-44 w-full rounded-2xl" />
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                    <Skeleton className="h-24 rounded-xl" />
                    <Skeleton className="h-24 rounded-xl" />
                    <Skeleton className="h-24 rounded-xl" />
                </div>
                <Skeleton className="mt-6 h-80 w-full rounded-xl" />
            </div>
        );
    }

    const rating = user.averageRating ? Number(user.averageRating).toFixed(1) : null;

    return (
        <div className="page-container max-w-5xl py-8 sm:py-10 animate-fade-in">
            {/* Header card */}
            <div className="surface relative overflow-hidden">
                <div className="h-28 bg-brand sm:h-32" />
                <div className="flex flex-col gap-4 px-5 pb-6 sm:flex-row sm:items-end sm:justify-between sm:px-8">
                    <div className="-mt-12 flex flex-col gap-4 sm:flex-row sm:items-end">
                        <Avatar className="h-24 w-24 border-4 border-card shadow-elevated">
                            <AvatarImage src={`https://api.dicebear.com/9.x/initials/svg?seed=${user.name || 'User'}`} alt={user.name} />
                            <AvatarFallback className="text-2xl">{(user.name || 'U').charAt(0)}</AvatarFallback>
                        </Avatar>
                        {/* Nudged down so the name clears the banner's edge instead of sitting on it. */}
                        <div className="min-w-0 pb-1 sm:translate-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="truncate font-display text-2xl font-bold text-foreground">{user.name}</h1>
                                <Badge variant="brand">{roleLabel(user.role)}</Badge>
                            </div>
                            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                                <Mail className="h-3.5 w-3.5" /> {user.email}
                            </p>
                        </div>
                    </div>
                    {!isEditing && (
                        <Button variant="outline" onClick={() => setIsEditing(true)}>
                            <Edit2 /> Edit profile
                        </Button>
                    )}
                </div>
            </div>

            {/* Stats */}
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <StatCard
                    label="Rating"
                    value={
                        rating ? (
                            <span className="flex items-center gap-1.5">
                                {rating} <Star className="h-5 w-5 fill-warning text-warning" />
                            </span>
                        ) : (
                            "New"
                        )
                    }
                    icon={Star}
                    tone="warning"
                    hint={rating ? "Average from riders" : "No ratings yet"}
                />
                <StatCard label="Reviews" value={user.reviewCount || 0} icon={MessageSquare} tone="info" hint="Received from trips" />
                {isDriver ? (
                    <StatCard label="Vehicles" value={vehicles.length} icon={Car} tone="primary" hint="Registered on TripLy" />
                ) : (
                    <StatCard label="Account type" value={roleLabel(user.role)} icon={ShieldCheck} tone="success" hint="Book seats on any ride" />
                )}
            </div>

            <Tabs defaultValue="details" className="mt-8">
                <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl bg-muted p-1 sm:w-auto">
                    <TabsTrigger value="details" className="gap-2 rounded-lg px-4 py-2">
                        <User className="h-4 w-4" /> Personal details
                    </TabsTrigger>
                    {isDriver && (
                        <TabsTrigger value="vehicles" className="gap-2 rounded-lg px-4 py-2">
                            <Car className="h-4 w-4" /> Vehicles
                            <span className="rounded-full bg-primary/10 px-1.5 text-xs text-primary">{vehicles.length}</span>
                        </TabsTrigger>
                    )}
                    <TabsTrigger value="account" className="gap-2 rounded-lg px-4 py-2">
                        <Wallet className="h-4 w-4" /> Account
                    </TabsTrigger>
                </TabsList>

                {/* Personal details */}
                <TabsContent value="details" className="mt-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Personal information</CardTitle>
                            <CardDescription>This is how drivers and passengers see you on TripLy.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-5">
                            <div className="grid gap-5 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="profile-name">Full name</Label>
                                    <div className="relative">
                                        <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                        <Input
                                            id="profile-name"
                                            value={isEditing ? profileForm.name : user.name}
                                            onChange={(e) => setProfileForm(prev => ({ ...prev, name: e.target.value }))}
                                            disabled={!isEditing}
                                            className="pl-10"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="profile-phone">Phone</Label>
                                    <div className="relative">
                                        <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                        <Input
                                            id="profile-phone"
                                            type="tel"
                                            value={isEditing ? profileForm.phone : (user.phone || 'Not added')}
                                            onChange={(e) => setProfileForm(prev => ({ ...prev, phone: e.target.value }))}
                                            disabled={!isEditing}
                                            className="pl-10"
                                        />
                                    </div>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="profile-email">Email</Label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                    <Input id="profile-email" value={user.email} disabled className="pl-10" />
                                </div>
                                <p className="text-xs text-muted-foreground">Your email is used to sign in and can't be changed.</p>
                            </div>

                            <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
                                {isEditing ? (
                                    <>
                                        <Button
                                            variant="outline"
                                            onClick={() => {
                                                setIsEditing(false);
                                                setProfileForm({ name: user.name, phone: user.phone || "" });
                                            }}
                                        >
                                            Cancel
                                        </Button>
                                        <Button onClick={handleUpdateProfile} disabled={loading}>
                                            {loading ? <Loader2 className="animate-spin" /> : <Save />} Save changes
                                        </Button>
                                    </>
                                ) : (
                                    <Button variant="outline" onClick={() => setIsEditing(true)}>
                                        <Edit2 /> Edit details
                                    </Button>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Vehicles (driver only) */}
                {isDriver && (
                    <TabsContent value="vehicles" className="mt-6 space-y-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="font-display text-lg font-bold">My vehicles</h2>
                                <p className="text-sm text-muted-foreground">Vehicles you can assign when offering a ride.</p>
                            </div>
                            <Button
                                onClick={() => {
                                    setVehicleForm(emptyVehicleForm);
                                    setIsAddVehicleOpen(true);
                                }}
                            >
                                <Plus /> Add vehicle
                            </Button>
                        </div>

                        {vehicles.length === 0 ? (
                            <EmptyState
                                icon={Car}
                                title="No vehicles yet"
                                description="Add your car so passengers know what to look for at pickup."
                                action={
                                    <Button onClick={() => { setVehicleForm(emptyVehicleForm); setIsAddVehicleOpen(true); }}>
                                        <Plus /> Add your first vehicle
                                    </Button>
                                }
                            />
                        ) : (
                            <div className="grid gap-4 md:grid-cols-2">
                                {vehicles.map((v) => (
                                    <Card key={v.id} className="group overflow-hidden">
                                        <div className="relative aspect-[16/9] bg-muted">
                                            {v.imageUrl ? (
                                                <img src={v.imageUrl} alt={v.model} className="h-full w-full object-cover" />
                                            ) : (
                                                <div className="flex h-full items-center justify-center">
                                                    <Car className="h-14 w-14 text-muted-foreground/40" />
                                                </div>
                                            )}
                                            {v.extraImages?.length > 0 && (
                                                <Badge variant="muted" className="absolute bottom-3 left-3 bg-background/80 backdrop-blur">
                                                    +{v.extraImages.length} photos
                                                </Badge>
                                            )}
                                            <div className="absolute right-3 top-3 flex gap-1.5">
                                                <Button
                                                    size="icon"
                                                    variant="glass"
                                                    className="h-8 w-8"
                                                    onClick={() => openEditVehicle(v)}
                                                    aria-label={`Edit ${v.model}`}
                                                >
                                                    <Edit2 />
                                                </Button>
                                                <Button
                                                    size="icon"
                                                    variant="glass"
                                                    className="h-8 w-8 text-destructive hover:text-destructive"
                                                    onClick={() => setPendingDeleteId(v.id)}
                                                    aria-label={`Delete ${v.model}`}
                                                >
                                                    <Trash2 />
                                                </Button>
                                            </div>
                                        </div>
                                        <CardContent className="p-5">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <h3 className="truncate font-display text-lg font-semibold">{v.model}</h3>
                                                    <p className="mt-0.5 inline-block rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs uppercase tracking-wider text-muted-foreground">
                                                        {v.plateNumber}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="mt-4 flex flex-wrap gap-2">
                                                <Badge variant="brand"><Users className="h-3 w-3" /> {v.capacity} seats</Badge>
                                                {v.acAvailable && <Badge variant="info"><Snowflake className="h-3 w-3" /> AC</Badge>}
                                                {v.sunroofAvailable && <Badge variant="warning"><Sun className="h-3 w-3" /> Sunroof</Badge>}
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        )}
                    </TabsContent>
                )}

                {/* Account shortcuts */}
                <TabsContent value="account" className="mt-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                        {[
                            { to: "/payment-reports", icon: Wallet, title: "Wallet & reports", text: "Earnings, spending and downloadable reports." },
                            { to: "/history", icon: Receipt, title: "Payment history", text: "Every payment you've made or received." },
                        ].map(({ to, icon: Icon, title, text }) => (
                            <Link key={to} to={to} className="surface group flex items-start gap-4 p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40">
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                    <Icon className="h-5 w-5" />
                                </div>
                                <div>
                                    <p className="font-semibold text-foreground group-hover:text-primary">{title}</p>
                                    <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
                                </div>
                            </Link>
                        ))}
                    </div>
                    <p className="mt-4 text-sm text-muted-foreground">
                        Need to change your password? Use <span className="font-medium text-foreground">Change password</span> in the account menu at the top right.
                    </p>
                </TabsContent>
            </Tabs>

            {/* Add / edit vehicle dialog */}
            <Dialog
                open={isAddVehicleOpen}
                onOpenChange={(open) => {
                    setIsAddVehicleOpen(open);
                    if (!open) setVehicleForm(emptyVehicleForm);
                }}
            >
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{vehicleForm.id ? "Edit vehicle" : "Add a vehicle"}</DialogTitle>
                        <DialogDescription>Passengers see these details when they book your rides.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-5 py-2">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label htmlFor="v-model">Vehicle model</Label>
                                <Input
                                    id="v-model"
                                    placeholder="e.g. Honda City"
                                    value={vehicleForm.model}
                                    onChange={(e) => setVehicleForm(prev => ({ ...prev, model: e.target.value }))}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="v-plate">License plate</Label>
                                <Input
                                    id="v-plate"
                                    placeholder="MH 01 AB 1234"
                                    className="uppercase placeholder:normal-case"
                                    value={vehicleForm.plateNumber}
                                    onChange={(e) => setVehicleForm(prev => ({ ...prev, plateNumber: e.target.value }))}
                                />
                            </div>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label htmlFor="v-capacity">Seating capacity</Label>
                                <Input
                                    id="v-capacity"
                                    type="number"
                                    min="1"
                                    max="7"
                                    value={vehicleForm.capacity}
                                    onChange={(e) => setVehicleForm(prev => ({ ...prev, capacity: e.target.value }))}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Amenities</Label>
                                <div className="flex h-10 items-center gap-5">
                                    <label htmlFor="new-ac" className="flex cursor-pointer items-center gap-2 text-sm">
                                        <Checkbox
                                            id="new-ac"
                                            checked={vehicleForm.acAvailable}
                                            onCheckedChange={(c) => setVehicleForm(prev => ({ ...prev, acAvailable: c === true }))}
                                        />
                                        <Snowflake className="h-3.5 w-3.5 text-info" /> AC
                                    </label>
                                    <label htmlFor="new-sunroof" className="flex cursor-pointer items-center gap-2 text-sm">
                                        <Checkbox
                                            id="new-sunroof"
                                            checked={vehicleForm.sunroofAvailable}
                                            onCheckedChange={(c) => setVehicleForm(prev => ({ ...prev, sunroofAvailable: c === true }))}
                                        />
                                        <Sun className="h-3.5 w-3.5 text-warning" /> Sunroof
                                    </label>
                                </div>
                            </div>
                        </div>

                        {/* Main image */}
                        <div className="space-y-2">
                            <Label>Main photo <span className="font-normal text-muted-foreground">(optional)</span></Label>
                            <label className="relative flex aspect-[16/7] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-input bg-muted/40 transition-colors hover:border-primary/50 hover:bg-primary/5">
                                {vehicleForm.imageUrl ? (
                                    <>
                                        <img src={vehicleForm.imageUrl} alt="Vehicle" className="absolute inset-0 h-full w-full object-cover" />
                                        <span className="absolute bottom-2 right-2 rounded-md bg-background/85 px-2 py-1 text-xs font-medium backdrop-blur">Replace photo</span>
                                    </>
                                ) : (
                                    <>
                                        {uploadingMain ? <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /> : <ImagePlus className="h-6 w-6 text-muted-foreground" />}
                                        <span className="mt-2 text-sm font-medium">{uploadingMain ? "Uploading…" : "Upload a photo"}</span>
                                        <span className="text-xs text-muted-foreground">PNG or JPG, up to 10 MB</span>
                                    </>
                                )}
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                            setUploadingMain(true);
                                            try {
                                                const url = await userService.uploadImage(file);
                                                setVehicleForm(prev => ({ ...prev, imageUrl: url }));
                                                toast.success("Main image uploaded!");
                                            } catch (err) {
                                                toast.error("Failed to upload image");
                                            } finally {
                                                setUploadingMain(false);
                                            }
                                        }
                                    }}
                                />
                            </label>
                        </div>

                        {/* Extra images */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label>More photos</Label>
                                <span className="text-xs text-muted-foreground">{vehicleForm.extraImages?.length || 0}/10</span>
                            </div>
                            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                                {vehicleForm.extraImages?.map((img, idx) => (
                                    <div key={idx} className="group relative aspect-square overflow-hidden rounded-lg border border-border">
                                        <img src={img} alt="" className="h-full w-full object-cover" />
                                        <button
                                            type="button"
                                            className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-background/90 text-destructive shadow-sm"
                                            onClick={() => setVehicleForm(prev => ({
                                                ...prev,
                                                extraImages: prev.extraImages.filter((_, i) => i !== idx)
                                            }))}
                                            aria-label="Remove photo"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))}
                                {(!vehicleForm.extraImages || vehicleForm.extraImages.length < 10) && (
                                    <label className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border border-dashed border-input text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/5">
                                        {uploadingExtra ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            className="sr-only"
                                            onChange={async (e) => {
                                                const files = e.target.files;
                                                if (files) {
                                                    const newImages = [...(vehicleForm.extraImages || [])];
                                                    if (newImages.length + files.length > 10) {
                                                        toast.error("You can only upload up to 10 images.");
                                                        return;
                                                    }

                                                    setUploadingExtra(true);
                                                    for (let i = 0; i < files.length; i++) {
                                                        try {
                                                            const url = await userService.uploadImage(files[i]);
                                                            newImages.push(url);
                                                        } catch (err) {
                                                            console.error("Failed upload", err);
                                                        }
                                                    }
                                                    setUploadingExtra(false);
                                                    setVehicleForm(prev => ({ ...prev, extraImages: newImages }));
                                                    toast.success("Images added!");
                                                }
                                            }}
                                        />
                                    </label>
                                )}
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setIsAddVehicleOpen(false)}>Cancel</Button>
                        <Button onClick={handleAddVehicle} disabled={loading || uploadingMain || uploadingExtra}>
                            {loading && <Loader2 className="animate-spin" />}
                            {loading ? "Saving…" : (vehicleForm.id ? "Update vehicle" : "Add vehicle")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete confirmation */}
            <AlertDialog open={pendingDeleteId !== null} onOpenChange={(open) => !open && setPendingDeleteId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete this vehicle?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This vehicle will be permanently removed from your profile.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-destructive hover:bg-destructive/90"
                            disabled={loading}
                            onClick={(e) => {
                                e.preventDefault();
                                if (pendingDeleteId !== null) handleDeleteVehicle(pendingDeleteId);
                            }}
                        >
                            {loading ? "Deleting…" : "Delete vehicle"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default Profile;
