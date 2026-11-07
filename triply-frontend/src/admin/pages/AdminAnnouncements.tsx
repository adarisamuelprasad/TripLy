import { useState } from "react";
import { Bell, Loader2, Megaphone, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { authService } from "@/services/authService";
import { adminApi, apiError, Audience } from "../adminApi";
import { DemoAccounts } from "../demoAdmin";
import { AdminPage, day, EmptyRows, ErrorRows, FilterPills, LoadingRows, Panel, useLoad } from "../kit";

const audienceLabel: Record<Audience, string> = { ALL: "Everyone", DRIVERS: "Drivers", PASSENGERS: "Passengers" };

/** Send a notification to everyone, or only drivers or passengers. It arrives live in their bell. */
const AdminAnnouncements = () => {
  const { data, loading, error, reload } = useLoad(() => adminApi.announcements());
  const [audience, setAudience] = useState<Audience>("ALL");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const demo = authService.currentUser?.email === DemoAccounts.ADMIN;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      const a = await adminApi.announce({ title: title.trim(), message: message.trim(), audience });
      toast.success(`Sent to ${a.recipients} ${a.recipients === 1 ? "person" : "people"}`);
      setTitle("");
      setMessage("");
      reload(true);
    } catch (err) {
      toast.error(apiError(err, "Couldn't send the announcement"));
    } finally {
      setSending(false);
    }
  };

  return (
    <AdminPage title="Announcements" description="Tell people about route changes, holidays or new features. It reaches everyone who is online straight away.">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="New announcement" bodyClassName="p-5">
          <form onSubmit={send} className="space-y-5">
            <div className="space-y-2">
              <Label>Send to</Label>
              <FilterPills<Audience>
                value={audience}
                onChange={setAudience}
                options={(["ALL", "DRIVERS", "PASSENGERS"] as Audience[]).map((a) => ({ value: a, label: audienceLabel[a] }))}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="ann-title">Title</Label>
                <span className="text-xs text-muted-foreground">{title.length}/80</span>
              </div>
              <Input id="ann-title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Diwali weekend: more rides on the Hyderabad routes" required />
            </div>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="ann-message">Message</Label>
                <span className="text-xs text-muted-foreground">{message.length}/500</span>
              </div>
              <Textarea
                id="ann-message"
                rows={5}
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Drivers are adding extra trips from Friday. Book early to get a seat."
                required
              />
            </div>
            {demo && <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">As the demo admin, this only reaches sample accounts.</p>}
            <Button type="submit" disabled={sending || !title.trim() || !message.trim()}>
              {sending ? <Loader2 className="animate-spin" /> : <Send />} Send to {audienceLabel[audience].toLowerCase()}
            </Button>
          </form>
        </Panel>

        <Panel title="Preview" bodyClassName="p-5">
          <p className="mb-3 text-sm text-muted-foreground">How it appears in the notification bell:</p>
          <div className="rounded-xl border bg-card p-4 shadow-soft">
            <div className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Megaphone className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{title || "Your title"}</p>
                <p className="mt-0.5 whitespace-pre-line text-sm text-muted-foreground">{message || "Your message"}</p>
                <p className="mt-1 text-xs text-muted-foreground">Just now · TripLy</p>
              </div>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
            <Bell className="h-3.5 w-3.5" /> Blocked accounts and admins don't receive announcements.
          </p>
        </Panel>
      </div>

      <Panel title="Sent" className="mt-6" bodyClassName="divide-y">
        {error ? (
          <ErrorRows message={error} onRetry={() => reload()} />
        ) : loading ? (
          <LoadingRows rows={3} />
        ) : !data?.length ? (
          <EmptyRows title="Nothing sent yet" />
        ) : (
          data.map((a) => (
            <div key={a.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold">{a.title}</p>
                <p className="mt-0.5 whitespace-pre-line text-sm text-muted-foreground">{a.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {day(a.createdAt)}
                  {a.sentBy ? ` · by ${a.sentBy}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Badge variant="brand">{audienceLabel[a.audience] ?? a.audience}</Badge>
                <Badge variant="muted">{a.recipients} reached</Badge>
              </div>
            </div>
          ))
        )}
      </Panel>
    </AdminPage>
  );
};

export default AdminAnnouncements;
