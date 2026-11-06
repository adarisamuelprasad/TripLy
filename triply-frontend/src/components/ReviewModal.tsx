import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Loader2, Star } from "lucide-react";
import { useState } from "react";
import { reviewService } from "@/services/reviewService";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface ReviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    rideId: number;
    revieweeId: number;
    onSuccess?: () => void;
}

const ratingLabels = ["", "Poor", "Fair", "Good", "Great", "Excellent"];
const MAX_COMMENT = 500;

export function ReviewModal({ isOpen, onClose, rideId, revieweeId, onSuccess }: ReviewModalProps) {
    const [rating, setRating] = useState(5);
    const [hover, setHover] = useState(0);
    const [comment, setComment] = useState("");
    const [loading, setLoading] = useState(false);

    const handleSubmit = async () => {
        try {
            setLoading(true);
            await reviewService.addReview({
                rideId,
                revieweeId,
                rating,
                comment
            });
            toast.success("Review submitted!");
            if (onSuccess) onSuccess();
            onClose();
        } catch (error) {
            console.error(error);
            toast.error("Failed to submit review. You may have already reviewed this ride.");
        } finally {
            setLoading(false);
        }
    };

    const shown = hover || rating;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[440px]">
                <DialogHeader className="text-center sm:text-center">
                    <DialogTitle>Rate your experience</DialogTitle>
                    <DialogDescription>Your feedback helps keep TripLy safe and reliable for everyone.</DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-5 py-2">
                    <div className="flex flex-col items-center gap-2">
                        <div className="flex gap-1" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Rating">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                    key={star}
                                    type="button"
                                    role="radio"
                                    aria-checked={rating === star}
                                    aria-label={`${star} star${star > 1 ? "s" : ""}`}
                                    onClick={() => setRating(star)}
                                    onMouseEnter={() => setHover(star)}
                                    className="rounded-md p-1 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                    <Star
                                        className={cn(
                                            "h-9 w-9 transition-colors",
                                            star <= shown ? "fill-warning text-warning" : "text-muted-foreground/30",
                                        )}
                                    />
                                </button>
                            ))}
                        </div>
                        <p className="h-5 text-sm font-semibold text-foreground">{ratingLabels[shown]}</p>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="review-comment">Comment <span className="font-normal text-muted-foreground">(optional)</span></Label>
                        <Textarea
                            id="review-comment"
                            placeholder="What went well? Anything that could be better?"
                            value={comment}
                            maxLength={MAX_COMMENT}
                            onChange={(e) => setComment(e.target.value)}
                            className="min-h-[110px] resize-none"
                        />
                        <p className="text-right text-xs text-muted-foreground">{comment.length}/{MAX_COMMENT}</p>
                    </div>
                </div>

                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSubmit} disabled={loading}>
                        {loading && <Loader2 className="animate-spin" />}
                        Submit review
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
