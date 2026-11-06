import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  Sun,
  Wind,
  Car,
  Star,
  MessageSquareQuote,
  Zap,
  Armchair,
  PawPrint,
  Cigarette,
  BadgeCheck,
  Clock,
  CalendarDays,
  Phone,
  ChevronLeft,
  ChevronRight,
  Edit2,
  X,
  Upload,
  Loader2,
} from "lucide-react";
import { format, isToday, isTomorrow } from "date-fns";
import { useNavigate } from "react-router-dom";
import { authService } from "@/services/authService";
import { Ride, rideService } from "@/services/rideService";
import { bookingService } from "@/services/bookingService";
import { userService } from "@/services/userService";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";

interface RideCardProps {
  ride: Ride;
  onBook?: (ride: Ride) => void;
}

const AMENITIES = [
  { key: "acAvailable", label: "AC", icon: Wind },
  { key: "sunroofAvailable", label: "Sunroof", icon: Sun },
  { key: "instantBooking", label: "Instant booking", icon: Zap },
  { key: "maxTwoInBack", label: "Max 2 in back", icon: Armchair },
  { key: "petsAllowed", label: "Pets allowed", icon: PawPrint },
  { key: "smokingAllowed", label: "Smoking allowed", icon: Cigarette },
] as const;

type AmenityKey = (typeof AMENITIES)[number]["key"];

/** Average intercity speed used to estimate arrival time. */
const AVG_SPEED_KMH = 50;

const formatDuration = (km: number) => {
  const mins = Math.round((km / AVG_SPEED_KMH) * 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m.toString().padStart(2, "0")}m` : `${m}m`;
};

const dayLabel = (d: Date) => (isToday(d) ? "Today" : isTomorrow(d) ? "Tomorrow" : format(d, "EEE, d MMM"));

const RideCard = ({ ride, onBook }: RideCardProps) => {
  const departureDate = new Date(ride.departureTime);
  const arrivalDate = ride.distanceKm
    ? new Date(departureDate.getTime() + (ride.distanceKm / AVG_SPEED_KMH) * 3600000)
    : null;
  const navigate = useNavigate();
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [requesting, setRequesting] = useState(false);

  // Returns true when the current user is allowed to proceed to the confirm step
  const canRequest = () => {
    if (!authService.isLoggedIn()) {
      navigate(`/login?redirect=/book&rideId=${ride.id}`);
      return false;
    }
    const user = authService.currentUser;
    if (user?.role === "DRIVER" || user?.role === "ROLE_DRIVER" || user?.role === "ROLE_ADMIN") {
      toast.error("Drivers and Admins cannot book rides.");
      return false;
    }
    return true;
  };

  const handleBookClick = () => {
    if (canRequest()) setIsConfirmOpen(true);
  };

  const confirmRequest = async () => {
    // User is logged in, request ride
    if (onBook) {
      try {
        setRequesting(true);
        setIsDetailsOpen(false);
        await bookingService.bookRide(ride.id, 1);
        toast.success("Request sent! The driver will review it shortly.");
      } catch (error: any) {
        console.error(error);
        const msg = typeof error.response?.data === "string" ? error.response.data : "Failed to request ride";
        toast.error(msg);
      } finally {
        setRequesting(false);
        setIsConfirmOpen(false);
      }
    } else {
      setIsConfirmOpen(false);
    }
  };

  const model = ride.vehicleModel || ride.driver?.vehicleModel || "Standard Vehicle";
  const plate = ride.vehiclePlate || ride.driver?.licensePlate;
  const image = ride.vehicleImage;

  // Carousel Logic
  const allImages = useMemo(() => {
    const images = [];
    if (image) images.push(image);
    if (ride.extraImages && ride.extraImages.length > 0) {
      images.push(...ride.extraImages);
    }
    return images;
  }, [image, ride.extraImages]);

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  // Edit State
  const [editFormData, setEditFormData] = useState({
    model: "",
    plateNumber: "",
    acAvailable: false,
    sunroofAvailable: false,
    instantBooking: false,
    maxTwoInBack: false,
    petsAllowed: false,
    smokingAllowed: false,
    imageUrl: "",
    extraImages: [] as string[],
  });

  const isOwner = authService.currentUser?.id === ride.driver?.id;
  const isAdmin = authService.currentUser?.role === "ROLE_ADMIN";
  const isClosed = ride.status === "COMPLETED" || ride.status === "CANCELLED";
  const showBook = !!onBook && !isAdmin;
  const amenities = AMENITIES.filter((a) => ride[a.key]);
  const lowSeats = ride.availableSeats > 0 && ride.availableSeats <= 2;

  const nextImage = () => setCurrentImageIndex((prev) => (prev + 1) % allImages.length);
  const prevImage = () => setCurrentImageIndex((prev) => (prev - 1 + allImages.length) % allImages.length);

  const startEditing = () => {
    setEditFormData({
      model: ride.vehicleModel || "",
      plateNumber: ride.vehiclePlate || "",
      acAvailable: ride.acAvailable || false,
      sunroofAvailable: ride.sunroofAvailable || false,
      instantBooking: ride.instantBooking || false,
      maxTwoInBack: ride.maxTwoInBack || false,
      petsAllowed: ride.petsAllowed || false,
      smokingAllowed: ride.smokingAllowed || false,
      imageUrl: ride.vehicleImage || "",
      extraImages: ride.extraImages ? [...ride.extraImages] : [],
    });
    setIsEditing(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;

    // Max 10 images constraint check
    const currentCount = (editFormData.imageUrl ? 1 : 0) + editFormData.extraImages.length;
    const newFilesCount = e.target.files.length;

    if (currentCount + newFilesCount > 10) {
      toast.error("You can only have up to 10 images in total.");
      return;
    }

    try {
      setEditLoading(true);
      const newUrls: string[] = [];

      // Upload all selected files
      for (let i = 0; i < e.target.files.length; i++) {
        const file = e.target.files[i];

        if (!file.type.startsWith("image/")) {
          toast.error(`File ${file.name} is not an image`);
          continue;
        }

        if (file.size > 10 * 1024 * 1024) {
          toast.error(`File ${file.name} is too large. Max size is 10MB`);
          continue;
        }

        const url = await userService.uploadImage(file);
        newUrls.push(url);
      }

      if (newUrls.length === 0) {
        toast.error("No images were uploaded successfully");
        return;
      }

      setEditFormData((prev) => {
        // If no main image, set first uploaded as main, rest as extra
        let newMain = prev.imageUrl;
        const newExtra = [...prev.extraImages];

        newUrls.forEach((url) => {
          if (!newMain) {
            newMain = url;
          } else {
            newExtra.push(url);
          }
        });

        return { ...prev, imageUrl: newMain, extraImages: newExtra };
      });
      toast.success(`${newUrls.length} image(s) uploaded successfully`);
    } catch (error: any) {
      console.error("Image upload error:", error);
      const errorMessage = error.response?.data?.message || error.message || "Failed to upload images";
      toast.error(errorMessage);
    } finally {
      setEditLoading(false);
      e.target.value = "";
    }
  };

  const removeImage = (index: number, isMain: boolean) => {
    setEditFormData((prev) => {
      if (isMain) {
        // Remove main image, promote first extra image if available
        const newMain = prev.extraImages.length > 0 ? prev.extraImages[0] : "";
        const newExtra = prev.extraImages.length > 0 ? prev.extraImages.slice(1) : [];
        return { ...prev, imageUrl: newMain, extraImages: newExtra };
      }
      return { ...prev, extraImages: prev.extraImages.filter((_, i) => i !== index) };
    });
  };

  const saveChanges = async () => {
    try {
      setEditLoading(true);
      if (!authService.currentUser) return;

      await rideService.updateRide(ride.id, {
        vehicleId: undefined, // ensure we don't overwrite with ID
        model: editFormData.model,
        plateNumber: editFormData.plateNumber,
        imageUrl: editFormData.imageUrl,
        extraImages: editFormData.extraImages,
        acAvailable: editFormData.acAvailable,
        sunroofAvailable: editFormData.sunroofAvailable,
        instantBooking: editFormData.instantBooking,
        maxTwoInBack: editFormData.maxTwoInBack,
        petsAllowed: editFormData.petsAllowed,
        smokingAllowed: editFormData.smokingAllowed,
      });

      toast.success("Ride details updated successfully!");
      setIsEditing(false);
      window.location.reload(); // Simple reload to refresh data
    } catch (error) {
      console.error(error);
      toast.error("Failed to update ride details");
    } finally {
      setEditLoading(false);
    }
  };

  const rating = ride.driver?.averageRating;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-elevated">
      {/* Vehicle image */}
      <div className="relative h-36 w-full overflow-hidden bg-muted">
        {image ? (
          <img
            src={image}
            alt={model}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-primary/10 via-muted to-secondary/10">
            <Car className="h-12 w-12 text-muted-foreground/40" />
          </div>
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-background/90 px-2.5 py-1 text-xs font-semibold text-foreground shadow-sm backdrop-blur">
            <CalendarDays className="h-3.5 w-3.5 text-primary" />
            {dayLabel(departureDate)}
          </span>
          {ride.instantBooking && (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning px-2.5 py-1 text-xs font-semibold text-warning-foreground shadow-sm">
              <Zap className="h-3 w-3" /> Instant
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {/* Route timeline */}
        <div className="flex gap-3">
          <div className="flex flex-col items-center pt-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full border-2 border-primary bg-card" />
            <span className="my-1 w-px flex-1 bg-border" />
            <span className="h-2.5 w-2.5 rounded-full bg-primary" />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate text-sm font-semibold text-foreground" title={ride.source}>
                {ride.source}
              </p>
              <span className="shrink-0 text-sm font-bold tabular-nums">{format(departureDate, "HH:mm")}</span>
            </div>
            {ride.distanceKm ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                {formatDuration(ride.distanceKm)} · {ride.distanceKm.toFixed(0)} km
              </p>
            ) : null}
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate text-sm font-semibold text-foreground" title={ride.destination}>
                {ride.destination}
              </p>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                {arrivalDate ? format(arrivalDate, "HH:mm") : "--:--"}
              </span>
            </div>
          </div>
        </div>

        {/* Driver + price */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar className="h-9 w-9">
              <AvatarImage src={`https://api.dicebear.com/9.x/initials/svg?seed=${ride.driver?.name || "Driver"}`} />
              <AvatarFallback>{(ride.driver?.name || "D").charAt(0)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="flex items-center gap-1 truncate text-sm font-medium">
                <span className="truncate">{ride.driver?.name}</span>
                {ride.driver?.driverVerified && (
                  <BadgeCheck className="h-4 w-4 shrink-0 text-primary" aria-label="Verified driver" />
                )}
              </p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Star className="h-3 w-3 fill-warning text-warning" />
                {rating ? rating.toFixed(1) : "New driver"}
                {ride.driver?.reviewCount ? <span>({ride.driver.reviewCount})</span> : null}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-display text-xl font-bold leading-none">₹{ride.farePerSeat}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">per seat</p>
          </div>
        </div>

        {/* Seats + amenities */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Badge variant={ride.availableSeats === 0 ? "danger" : lowSeats ? "warning" : "success"}>
            <Users className="h-3 w-3" />
            {ride.availableSeats === 0
              ? "Full"
              : `${ride.availableSeats} seat${ride.availableSeats === 1 ? "" : "s"} left`}
          </Badge>
          {amenities.slice(0, 3).map((a) => (
            <span
              key={a.key}
              title={a.label}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-muted-foreground"
            >
              <a.icon className="h-3 w-3" />
              <span className="sr-only">{a.label}</span>
            </span>
          ))}
          {amenities.length > 3 && (
            <span className="text-xs text-muted-foreground">+{amenities.length - 3}</span>
          )}
        </div>

        <div className="mt-auto flex gap-2 pt-4">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => setIsDetailsOpen(true)}>
            Details
          </Button>
          {showBook && (
            <Button size="sm" className="flex-1" onClick={handleBookClick} disabled={ride.availableSeats === 0}>
              Request seat
            </Button>
          )}
        </div>
      </div>

      {/* Details / edit dialog */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{isEditing ? "Edit ride details" : `${ride.source} → ${ride.destination}`}</DialogTitle>
            <DialogDescription>
              {isEditing
                ? "Update the vehicle and amenities passengers will see."
                : format(departureDate, "EEEE, d MMMM yyyy 'at' h:mm a")}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-5 py-2">
            {!isEditing ? (
              <>
                <div className="group/carousel relative aspect-video w-full overflow-hidden rounded-lg bg-muted">
                  {allImages.length > 0 ? (
                    <>
                      <img
                        src={allImages[currentImageIndex]}
                        alt={`${model} view ${currentImageIndex + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {allImages.length > 1 && (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              prevImage();
                            }}
                            aria-label="Previous photo"
                            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-1.5 text-foreground shadow backdrop-blur transition hover:bg-background"
                          >
                            <ChevronLeft className="h-5 w-5" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              nextImage();
                            }}
                            aria-label="Next photo"
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-1.5 text-foreground shadow backdrop-blur transition hover:bg-background"
                          >
                            <ChevronRight className="h-5 w-5" />
                          </button>
                          <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1">
                            {allImages.map((_, idx) => (
                              <span
                                key={idx}
                                className={cn(
                                  "h-1.5 rounded-full bg-white transition-all",
                                  idx === currentImageIndex ? "w-4" : "w-1.5 opacity-60",
                                )}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="flex h-full items-center justify-center text-muted-foreground">
                      <Car className="h-16 w-16 opacity-20" />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Vehicle</p>
                    <p className="mt-1 text-sm font-semibold">{model}</p>
                    {plate && <p className="text-xs text-muted-foreground">{plate}</p>}
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Driver</p>
                    <p className="mt-1 flex items-center gap-1 text-sm font-semibold">
                      {ride.driver?.name}
                      {ride.driver?.driverVerified && <BadgeCheck className="h-4 w-4 text-primary" />}
                    </p>
                    {ride.driver?.phone && (
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Phone className="h-3 w-3" /> {ride.driver.phone}
                      </p>
                    )}
                    <p className="mt-1 flex items-center gap-1 text-xs">
                      <Star className="h-3 w-3 fill-warning text-warning" />
                      <span className="font-medium">{rating ? rating.toFixed(1) : "New"}</span>
                      <span className="text-muted-foreground">({ride.driver?.reviewCount || 0} reviews)</span>
                    </p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-sm font-semibold">Features & amenities</p>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="brand">
                      <Users className="h-3 w-3" /> {ride.availableSeats} seats available
                    </Badge>
                    {amenities.map((a) => (
                      <Badge key={a.key} variant="muted">
                        <a.icon className="h-3 w-3" /> {a.label}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 rounded-lg bg-muted/60 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Price per passenger</span>
                    <span className="font-display text-xl font-bold">₹{ride.farePerSeat}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Departure</span>
                    <span className="text-sm font-medium">{format(departureDate, "d MMM yyyy, h:mm a")}</span>
                  </div>
                  {ride.distanceKm ? (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Distance</span>
                      <span className="text-sm font-medium">
                        {ride.distanceKm.toFixed(0)} km · ~{formatDuration(ride.distanceKm)}
                      </span>
                    </div>
                  ) : null}
                </div>

                {ride.reviews && ride.reviews.length > 0 && (
                  <div className="space-y-3 border-t border-border pt-4">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <Star className="h-4 w-4 fill-warning text-warning" />
                      Reviews ({ride.reviews.length})
                    </p>
                    <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                      {ride.reviews.map((review: any) => (
                        <div key={review.id} className="space-y-1 rounded-lg border border-border p-3 text-sm">
                          <div className="flex items-start justify-between">
                            <span className="text-xs font-semibold">{review.reviewer?.name || "Passenger"}</span>
                            <div className="flex text-warning">
                              {[...Array(5)].map((_, i) => (
                                <Star
                                  key={i}
                                  className={cn("h-3 w-3", i < review.rating ? "fill-current" : "opacity-25")}
                                />
                              ))}
                            </div>
                          </div>
                          {review.comment && (
                            <p className="flex gap-1.5 text-xs text-muted-foreground">
                              <MessageSquareQuote className="h-3 w-3 shrink-0 opacity-60" />
                              <span className="italic">{review.comment}</span>
                            </p>
                          )}
                          <p className="text-right text-[11px] text-muted-foreground">
                            {new Date(review.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-5">
                <div className="space-y-2">
                  <Label>Vehicle photos (max 10)</Label>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {editFormData.imageUrl && (
                      <div className="relative aspect-square overflow-hidden rounded-lg border border-border">
                        <img src={editFormData.imageUrl} alt="Main vehicle" className="h-full w-full object-cover" />
                        <span className="absolute bottom-1 left-1 rounded bg-background/90 px-1.5 text-[10px] font-semibold">
                          Cover
                        </span>
                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() => removeImage(0, true)}
                          className="absolute right-1 top-1 rounded-full bg-destructive p-0.5 text-destructive-foreground"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                    {editFormData.extraImages.map((img, idx) => (
                      <div key={idx} className="relative aspect-square overflow-hidden rounded-lg border border-border">
                        <img src={img} alt={`Vehicle ${idx + 2}`} className="h-full w-full object-cover" />
                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() => removeImage(idx, false)}
                          className="absolute right-1 top-1 rounded-full bg-destructive p-0.5 text-destructive-foreground"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    {(editFormData.imageUrl ? 1 : 0) + editFormData.extraImages.length < 10 && (
                      <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-input text-muted-foreground transition-colors hover:border-primary hover:bg-primary/5 hover:text-primary">
                        {editLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
                        <span className="mt-1 text-xs">Add</span>
                        <input
                          type="file"
                          className="hidden"
                          accept="image/*"
                          multiple
                          onChange={handleImageUpload}
                          disabled={editLoading}
                        />
                      </label>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor={`model-${ride.id}`}>Vehicle model</Label>
                    <Input
                      id={`model-${ride.id}`}
                      value={editFormData.model}
                      onChange={(e) => setEditFormData({ ...editFormData, model: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`plate-${ride.id}`}>License plate</Label>
                    <Input
                      id={`plate-${ride.id}`}
                      value={editFormData.plateNumber}
                      onChange={(e) => setEditFormData({ ...editFormData, plateNumber: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Features & amenities</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {AMENITIES.map((a) => {
                      const checked = editFormData[a.key as AmenityKey];
                      return (
                        <label
                          key={a.key}
                          className={cn(
                            "flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm transition-colors",
                            checked ? "border-primary bg-primary/5 text-primary" : "border-border hover:bg-muted",
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => setEditFormData({ ...editFormData, [a.key]: e.target.checked })}
                            className="h-4 w-4 accent-[hsl(var(--primary))]"
                          />
                          <a.icon className="h-3.5 w-3.5" /> {a.label}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            {!isEditing ? (
              isOwner && !isClosed ? (
                <Button className="w-full" onClick={startEditing} variant="outline">
                  <Edit2 /> Edit details
                </Button>
              ) : (
                showBook &&
                !isClosed && (
                  <Button className="w-full" onClick={handleBookClick} disabled={ride.availableSeats === 0}>
                    Request seat · ₹{ride.farePerSeat}
                  </Button>
                )
              )
            ) : (
              <div className="flex w-full gap-2">
                <Button variant="outline" onClick={() => setIsEditing(false)} disabled={editLoading} className="flex-1">
                  Cancel
                </Button>
                <Button onClick={saveChanges} disabled={editLoading} className="flex-1">
                  {editLoading ? "Saving…" : "Save changes"}
                </Button>
              </div>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Booking confirmation */}
      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Request a seat on this ride?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>
                  {ride.source} → {ride.destination} · {format(departureDate, "EEE d MMM, h:mm a")}
                </p>
                <div className="flex items-center justify-between rounded-lg bg-muted p-3 text-foreground">
                  <span className="text-sm">1 seat</span>
                  <span className="font-display text-lg font-bold">₹{ride.farePerSeat}</span>
                </div>
                <p className="text-xs">The driver will accept or decline your request. You'll get a notification when they respond.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={requesting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={requesting}
              onClick={(e) => {
                e.preventDefault();
                confirmRequest();
              }}
            >
              {requesting ? "Sending…" : "Send request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
};

export default RideCard;
