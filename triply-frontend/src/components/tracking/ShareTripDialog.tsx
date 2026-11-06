import { useState } from "react";
import { Check, Copy, MessageCircle, RefreshCw, Share2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { shareUrlFor } from "@/services/trackingService";

interface ShareTripDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token?: string;
  source: string;
  destination: string;
  /** Drivers can revoke old links by issuing a new one */
  onResetLink?: () => Promise<void>;
}

const ShareTripDialog = ({ open, onOpenChange, token, source, destination, onResetLink }: ShareTripDialogProps) => {
  const [copied, setCopied] = useState(false);
  const [resetting, setResetting] = useState(false);
  const url = token ? shareUrlFor(token) : "";
  const message = `I'm travelling ${source} → ${destination} with TripLy. Follow my trip live: ${url}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Tracking link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy — select the link and copy it manually");
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: "Track my TripLy ride", text: message, url });
    } catch {
      /* user dismissed the share sheet */
    }
  };

  const reset = async () => {
    if (!onResetLink) return;
    setResetting(true);
    try {
      await onResetLink();
      toast.success("New link created. Previously shared links no longer work.");
    } catch {
      toast.error("Couldn't reset the link");
    } finally {
      setResetting(false);
    }
  };

  const canNativeShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Share2 className="h-5 w-5" />
          </div>
          <DialogTitle>Share live trip</DialogTitle>
          <DialogDescription>
            Anyone with this link can follow the vehicle on a map until shortly after the trip ends. No account needed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex gap-2">
            <Input value={url} readOnly onFocus={(e) => e.currentTarget.select()} aria-label="Tracking link" className="font-mono text-xs" />
            <Button variant="outline" size="icon" onClick={copy} aria-label="Copy link" className="shrink-0">
              {copied ? <Check className="text-success" /> : <Copy />}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              asChild
              className="bg-[#25D366] text-white hover:bg-[#25D366]/90"
            >
              <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                <MessageCircle /> WhatsApp
              </a>
            </Button>
            {canNativeShare ? (
              <Button variant="outline" onClick={nativeShare}>
                <Share2 /> More options
              </Button>
            ) : (
              <Button variant="outline" asChild>
                <a href={`sms:?&body=${encodeURIComponent(message)}`}>
                  <MessageCircle /> SMS
                </a>
              </Button>
            )}
          </div>

          <div className="flex items-start gap-2.5 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <p>
              Viewers see the route, live position, ETA, the driver's first name and vehicle. Phone numbers are never shared.
            </p>
          </div>

          {onResetLink && (
            <Button variant="ghost" size="sm" onClick={reset} disabled={resetting} className="w-full text-muted-foreground">
              <RefreshCw className={resetting ? "animate-spin" : ""} /> Stop sharing old links & create a new one
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ShareTripDialog;
