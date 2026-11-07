import { useState } from "react";
import { CheckCircle2, CreditCard, Database, Moon, RefreshCw, Server, Sun, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { authService } from "@/services/authService";
import { useIsDark } from "@/hooks/useIsDark";
import { adminApi, apiError } from "../adminApi";
import { AdminPage, ConfirmAction, ErrorRows, Field, LoadingRows, Panel, useLoad, when } from "../kit";

const uptime = (s: number) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

const AdminSettings = () => {
  const { data: sys, loading, error, reload } = useLoad(() => adminApi.system());
  const [confirmReset, setConfirmReset] = useState(false);
  const dark = useIsDark();
  const user = authService.currentUser;

  const setTheme = (next: "light" | "dark") => {
    localStorage.setItem("theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  return (
    <AdminPage title="Settings" description="System status, demo data and your console preferences." onRefresh={() => reload(true)} refreshing={loading}>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title="System status" bodyClassName="p-5">
          {error ? (
            <ErrorRows message={error} onRetry={() => reload()} />
          ) : loading || !sys ? (
            <LoadingRows rows={3} />
          ) : (
            <div className="space-y-5">
              <ul className="space-y-3">
                <li className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-sm">
                    <Database className="h-4 w-4 text-muted-foreground" /> Database
                  </span>
                  {sys.database === "UP" ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" /> Connected
                    </Badge>
                  ) : (
                    <Badge variant="danger">
                      <XCircle className="h-3 w-3" /> Down
                    </Badge>
                  )}
                </li>
                <li className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-sm">
                    <CreditCard className="h-4 w-4 text-muted-foreground" /> Card payments
                  </span>
                  {sys.paymentsMode === "stripe-test" ? <Badge variant="info">Stripe test mode</Badge> : <Badge variant="warning">Demo payments (no Stripe keys)</Badge>}
                </li>
                <li className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-sm">
                    <Server className="h-4 w-4 text-muted-foreground" /> API server
                  </span>
                  <Badge variant="success">Up {uptime(sys.uptimeSeconds)}</Badge>
                </li>
              </ul>
              <dl className="grid grid-cols-2 gap-4 border-t pt-5">
                <Field label="Server time">{when(sys.serverTime)}</Field>
                <Field label="Time zone">{sys.timezone ?? "—"}</Field>
                <Field label="Java">{sys.javaVersion ?? "—"}</Field>
                <Field label="Trips live now">{sys.liveTrips ?? 0}</Field>
              </dl>
            </div>
          )}
        </Panel>

        <Panel title="Demo data" bodyClassName="p-5">
          <p className="text-sm text-muted-foreground">
            The public demo logins share a set of sample drivers, passengers and rides, topped up every 3 hours. Reset it now to bring back a
            pending request, a booking waiting for payment, a trip that leaves soon and a finished trip to review.
          </p>
          <div className="mt-4 flex items-center justify-between gap-3">
            {sys ? (
              sys.demoData ? <Badge variant="success">Demo data on</Badge> : <Badge variant="muted">Demo data off</Badge>
            ) : (
              <span />
            )}
            <Button variant="outline" onClick={() => setConfirmReset(true)} disabled={sys ? !sys.demoData : false}>
              <RefreshCw /> Reset demo data
            </Button>
          </div>
        </Panel>

        <Panel title="Appearance" bodyClassName="p-5">
          <div className="grid grid-cols-2 gap-3">
            {(["light", "dark"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTheme(t)}
                className={`flex items-center justify-center gap-2 rounded-lg border p-4 text-sm font-medium transition-colors ${(t === "dark") === dark ? "border-primary bg-primary/5 text-primary" : "hover:bg-muted"}`}
              >
                {t === "light" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {t === "light" ? "Light" : "Dark"}
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Your account" bodyClassName="p-5">
          <dl className="grid grid-cols-2 gap-4">
            <Field label="Name">{user?.name}</Field>
            <Field label="Email">{user?.email}</Field>
          </dl>
          <p className="mt-4 text-xs text-muted-foreground">
            Admin rights come from the database role, not from anything you can change here. The public demo admin can only change sample data.
          </p>
        </Panel>
      </div>

      <ConfirmAction
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset the demo data?"
        description={<p>Sample rides and guided states are topped up again. Real accounts and their data aren't touched.</p>}
        confirmLabel="Reset demo data"
        onConfirm={async () => {
          try {
            const r = await adminApi.refreshDemo();
            toast.success(r.message || "Demo data reset");
            reload(true);
          } catch (e) {
            toast.error(apiError(e, "Couldn't reset the demo data"));
          }
        }}
      />
    </AdminPage>
  );
};

export default AdminSettings;
