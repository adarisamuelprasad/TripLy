import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BadgeCheck, Ban, Eye, MoreHorizontal, Pencil, ShieldCheck, Star, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminApi, AdminUser, apiError } from "../adminApi";
import {
  AdminPage,
  Avatar,
  ConfirmAction,
  EmptyRows,
  ErrorRows,
  FilterPills,
  LoadingRows,
  money,
  Panel,
  RoleBadge,
  SearchInput,
  Toolbar,
  useLoad,
  when,
} from "../kit";
import UserDetailSheet from "./UserDetailSheet";
import { cn } from "@/lib/utils";

type Filter = "ALL" | "PASSENGERS" | "DRIVERS" | "UNVERIFIED" | "BLOCKED" | "ADMINS";
type Pending = { kind: "block" | "delete" | "verify"; user: AdminUser } | null;

const AdminUsers = () => {
  const [params, setParams] = useSearchParams();
  const { data, loading, error, reload } = useLoad(() => adminApi.users());
  const users = useMemo(() => data ?? [], [data]);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [version, setVersion] = useState(0);
  const openId = params.get("open") ? Number(params.get("open")) : null;

  const open = (id: number | null) => {
    const next = new URLSearchParams(params);
    if (id == null) next.delete("open");
    else next.set("open", String(id));
    setParams(next, { replace: true });
  };

  const counts = {
    ALL: users.length,
    PASSENGERS: users.filter((u) => u.role === "ROLE_PASSENGER").length,
    DRIVERS: users.filter((u) => u.role === "ROLE_DRIVER").length,
    UNVERIFIED: users.filter((u) => u.role === "ROLE_DRIVER" && !u.driverVerified).length,
    BLOCKED: users.filter((u) => u.blocked).length,
    ADMINS: users.filter((u) => u.role === "ROLE_ADMIN").length,
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users
      .filter((u) => {
        if (filter === "PASSENGERS" && u.role !== "ROLE_PASSENGER") return false;
        if (filter === "DRIVERS" && u.role !== "ROLE_DRIVER") return false;
        if (filter === "UNVERIFIED" && !(u.role === "ROLE_DRIVER" && !u.driverVerified)) return false;
        if (filter === "BLOCKED" && !u.blocked) return false;
        if (filter === "ADMINS" && u.role !== "ROLE_ADMIN") return false;
        return !q || [u.name, u.email, u.phone, String(u.id)].some((v) => v?.toLowerCase().includes(q));
      })
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "") || b.id - a.id);
  }, [users, filter, query]);

  const afterChange = () => {
    reload(true);
    setVersion((v) => v + 1);
  };

  const run = async (p: NonNullable<Pending>) => {
    try {
      if (p.kind === "block") await adminApi.blockUser(p.user.id, !p.user.blocked);
      if (p.kind === "verify") await adminApi.verifyDriver(p.user.id);
      if (p.kind === "delete") {
        await adminApi.deleteUser(p.user.id);
        if (openId === p.user.id) open(null);
      }
      toast.success(
        p.kind === "block" ? (p.user.blocked ? `${p.user.name} unblocked` : `${p.user.name} blocked`) : p.kind === "verify" ? `${p.user.name} verified` : `${p.user.name} deleted`,
      );
      afterChange();
    } catch (e) {
      toast.error(apiError(e, "That didn't work"));
    }
  };

  const saveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    setSaving(true);
    try {
      await adminApi.updateUser(editing.id, {
        name: String(f.get("name") || ""),
        phone: String(f.get("phone") || ""),
        role: String(f.get("role") || editing.role),
        ...(editing.role === "ROLE_DRIVER"
          ? {
              vehicleModel: String(f.get("vehicleModel") || ""),
              licensePlate: String(f.get("licensePlate") || ""),
              capacity: f.get("capacity") ? Number(f.get("capacity")) : undefined,
            }
          : {}),
      });
      toast.success("Saved");
      setEditing(null);
      afterChange();
    } catch (err) {
      toast.error(apiError(err, "Couldn't save"));
    } finally {
      setSaving(false);
    }
  };

  const status = (u: AdminUser) => (
    <div className="flex flex-wrap gap-1.5">
      {u.blocked && <Badge variant="danger">Blocked</Badge>}
      {u.role === "ROLE_DRIVER" &&
        (u.driverVerified ? (
          <Badge variant="success">
            <BadgeCheck className="h-3 w-3" /> Verified
          </Badge>
        ) : (
          <Badge variant="warning">Unverified</Badge>
        ))}
      {!u.blocked && u.role !== "ROLE_DRIVER" && <Badge variant="muted">Active</Badge>}
    </div>
  );

  return (
    <AdminPage title="Users" description="Everyone on TripLy. Open a person to see their rides, bookings, payments and reviews." onRefresh={() => reload(true)} refreshing={loading}>
      <Panel>
        <Toolbar>
          <FilterPills<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: "All", count: counts.ALL },
              { value: "PASSENGERS", label: "Passengers", count: counts.PASSENGERS },
              { value: "DRIVERS", label: "Drivers", count: counts.DRIVERS },
              { value: "UNVERIFIED", label: "Unverified", count: counts.UNVERIFIED },
              { value: "BLOCKED", label: "Blocked", count: counts.BLOCKED },
              { value: "ADMINS", label: "Admins", count: counts.ADMINS },
            ]}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, email, phone or ID" />
        </Toolbar>
        {error ? (
          <ErrorRows message={error} onRetry={() => reload()} />
        ) : loading ? (
          <LoadingRows />
        ) : shown.length === 0 ? (
          <EmptyRows title="No users match" hint="Try another filter or search." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="pl-4">User</TableHead>
                <TableHead className="hidden lg:table-cell">Phone</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead className="hidden xl:table-cell">Rating</TableHead>
                <TableHead className="hidden xl:table-cell">Wallet</TableHead>
                <TableHead className="hidden md:table-cell">Joined</TableHead>
                <TableHead className="w-12 pr-4">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((u) => (
                <TableRow key={u.id} className={cn("cursor-pointer", u.blocked && "opacity-60")} onClick={() => open(u.id)}>
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate font-medium">
                          {u.name}
                          {u.demoAccount && <span className="rounded bg-muted px-1 text-[10px] font-medium text-muted-foreground">sample</span>}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{u.phone || "—"}</TableCell>
                  <TableCell>
                    <RoleBadge role={u.role} />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{status(u)}</TableCell>
                  <TableCell className="hidden text-sm xl:table-cell">
                    {u.reviewCount ? (
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 fill-warning text-warning" /> {(u.averageRating ?? 0).toFixed(1)}
                        <span className="text-xs text-muted-foreground">({u.reviewCount})</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-sm tabular-nums xl:table-cell">{u.role === "ROLE_DRIVER" ? money(u.walletBalance) : "—"}</TableCell>
                  <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground md:table-cell">{u.createdAt ? when(u.createdAt).split(",")[0] : "—"}</TableCell>
                  <TableCell className="pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${u.name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuLabel className="truncate text-xs text-muted-foreground">
                          #{u.id} · {u.name}
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => open(u.id)}>
                          <Eye className="mr-2 h-4 w-4" /> View details
                        </DropdownMenuItem>
                        {u.role !== "ROLE_ADMIN" && (
                          <>
                            {u.role === "ROLE_DRIVER" && !u.driverVerified && (
                              <DropdownMenuItem onClick={() => setPending({ kind: "verify", user: u })}>
                                <UserCheck className="mr-2 h-4 w-4 text-success" /> Verify driver
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem onClick={() => setEditing(u)}>
                              <Pencil className="mr-2 h-4 w-4" /> Edit details
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setPending({ kind: "block", user: u })}>
                              {u.blocked ? <ShieldCheck className="mr-2 h-4 w-4" /> : <Ban className="mr-2 h-4 w-4" />}
                              {u.blocked ? "Unblock user" : "Block user"}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setPending({ kind: "delete", user: u })} className="text-destructive focus:text-destructive">
                              <Trash2 className="mr-2 h-4 w-4" /> Delete user
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <UserDetailSheet
        userId={openId}
        onClose={() => open(null)}
        onEdit={setEditing}
        onBlock={(u) => setPending({ kind: "block", user: u })}
        onVerify={(u) => setPending({ kind: "verify", user: u })}
        version={version}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>{editing?.email}</DialogDescription>
          </DialogHeader>
          {editing && (
            <form onSubmit={saveEdit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name</Label>
                <Input id="edit-name" name="name" defaultValue={editing.name} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-phone">Phone</Label>
                <Input id="edit-phone" name="phone" defaultValue={editing.phone} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-role">Role</Label>
                <select
                  id="edit-role"
                  name="role"
                  defaultValue={editing.role}
                  className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15"
                >
                  <option value="ROLE_PASSENGER">Passenger</option>
                  <option value="ROLE_DRIVER">Driver</option>
                </select>
              </div>
              {editing.role === "ROLE_DRIVER" && (
                <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
                  <div className="space-y-2">
                    <Label htmlFor="edit-model">Vehicle model</Label>
                    <Input id="edit-model" name="vehicleModel" defaultValue={editing.vehicleModel} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label htmlFor="edit-plate">Licence plate</Label>
                      <Input id="edit-plate" name="licensePlate" defaultValue={editing.licensePlate} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="edit-capacity">Seats</Label>
                      <Input id="edit-capacity" name="capacity" type="number" min={1} max={7} defaultValue={editing.capacity} />
                    </div>
                  </div>
                </div>
              )}
              <DialogFooter className="gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save changes"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmAction
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title={
          pending?.kind === "delete"
            ? `Delete ${pending.user.name}?`
            : pending?.kind === "verify"
              ? `Verify ${pending?.user.name}?`
              : pending?.user.blocked
                ? `Unblock ${pending?.user.name}?`
                : `Block ${pending?.user.name}?`
        }
        description={
          pending?.kind === "delete"
            ? "This removes the account for good. People with rides or bookings can't be deleted: block them instead."
            : pending?.kind === "verify"
              ? "Passengers will see a verified badge next to their name."
              : pending?.user.blocked
                ? "They'll be able to sign in again."
                : "They won't be able to sign in until you unblock them."
        }
        confirmLabel={pending?.kind === "delete" ? "Delete user" : pending?.kind === "verify" ? "Verify" : pending?.user.blocked ? "Unblock" : "Block user"}
        destructive={pending?.kind === "delete" || (pending?.kind === "block" && !pending.user.blocked)}
        onConfirm={async () => {
          if (pending) await run(pending);
        }}
      />
    </AdminPage>
  );
};

export default AdminUsers;
