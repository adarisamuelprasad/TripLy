import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
    Wallet,
    TrendingUp,
    CreditCard,
    ReceiptText,
    ChevronLeft,
    Download,
    FileSpreadsheet,
    FileText,
    Search,
    ArrowRight,
} from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { paymentService, PaymentReport } from "@/services/paymentService";
import { bookingService } from "@/services/bookingService";
import { authService } from "@/services/authService";
import PageHeader from "@/components/common/PageHeader";
import StatCard from "@/components/common/StatCard";
import StatusBadge from "@/components/common/StatusBadge";
import EmptyState from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/LoadingState";
import { Skeleton } from "@/components/ui/skeleton";

const money = (n?: number) => `₹${(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const Payments = () => {
    const [report, setReport] = useState<PaymentReport | null>(null);
    const [loading, setLoading] = useState(true);
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("ALL");
    const navigate = useNavigate();
    const role = authService.currentUser?.role;
    const isAdmin = role === "ROLE_ADMIN";
    const isDriver = role === "ROLE_DRIVER" || role === "DRIVER";
    const isPassenger = role === "ROLE_PASSENGER" || !role;

    useEffect(() => {
        const fetchReport = async () => {
            try {
                const data = await paymentService.getReport();
                setReport(data);
            } catch (error) {
                console.error("Failed to fetch payment report", error);
            } finally {
                setLoading(false);
            }
        };

        fetchReport();
    }, []);

    const runExport = async (fn: () => unknown, label: string) => {
        try {
            await fn();
        } catch (error) {
            console.error(error);
            toast.error(`Couldn't download ${label}`);
        }
    };

    const rows: any[] = (report?.transactions || report?.earningsHistory || report?.bookings) || [];

    const statuses = useMemo(() => Array.from(new Set(rows.map((r) => r.status).filter(Boolean))) as string[], [rows]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return rows.filter((p) => {
            if (status !== "ALL" && p.status !== status) return false;
            if (!q) return true;
            return [p.transactionId, p.type, p.booking?.ride?.source, p.booking?.ride?.destination]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q));
        });
    }, [rows, query, status]);

    return (
        <div className="page-container py-8 sm:py-10 animate-fade-in">
            <button
                type="button"
                onClick={() => navigate(-1)}
                className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
                <ChevronLeft className="h-4 w-4" /> Back
            </button>

            <PageHeader
                icon={Wallet}
                eyebrow="Wallet"
                title="Wallet & reports"
                description={
                    isAdmin
                        ? "Platform revenue and every transaction across TripLy."
                        : isDriver
                            ? "Your balance, lifetime earnings and payout history."
                            : "What you've spent on rides and your full transaction history."
                }
                actions={
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline">
                                <Download /> Export
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuLabel className="text-xs text-muted-foreground">Bookings</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => runExport(() => bookingService.downloadReport(), "booking CSV")}>
                                <FileSpreadsheet className="mr-2 h-4 w-4" /> Booking report (CSV)
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => runExport(() => bookingService.downloadReportPdf(), "booking PDF")}>
                                <FileText className="mr-2 h-4 w-4" /> Booking report (PDF)
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel className="text-xs text-muted-foreground">Payments</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => runExport(() => paymentService.downloadReport(), "payment CSV")}>
                                <FileSpreadsheet className="mr-2 h-4 w-4" /> Payment report (CSV)
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => runExport(() => paymentService.downloadReportPdf(), "payment PDF")}>
                                <FileText className="mr-2 h-4 w-4" /> Payment report (PDF)
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                }
            />

            {/* Overview */}
            <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {loading ? (
                    Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[104px] rounded-xl" />)
                ) : (
                    <>
                        {isAdmin && (
                            <>
                                <StatCard label="Total revenue" value={money(report?.totalRevenue)} icon={TrendingUp} tone="success" />
                                <StatCard label="Total transactions" value={report?.totalTransactions ?? 0} icon={ReceiptText} tone="primary" />
                            </>
                        )}
                        {isDriver && (
                            <>
                                <StatCard label="Wallet balance" value={money(report?.walletBalance)} icon={Wallet} tone="primary" hint="Available for payout" />
                                <StatCard label="Lifetime earnings" value={money(report?.totalEarnings)} icon={TrendingUp} tone="success" />
                            </>
                        )}
                        {isPassenger && (
                            <StatCard label="Total spent" value={money(report?.totalSpent)} icon={CreditCard} tone="primary" />
                        )}
                        <StatCard label="Records" value={rows.length} icon={ReceiptText} tone="info" hint="In the history below" />
                    </>
                )}
            </div>

            {/* Transactions */}
            <div className="surface overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="font-display text-lg font-bold text-foreground">Transaction history</h2>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="relative sm:w-64">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="pl-9" />
                        </div>
                        <Select value={status} onValueChange={setStatus}>
                            <SelectTrigger className="sm:w-40">
                                <SelectValue placeholder="All statuses" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="ALL">All statuses</SelectItem>
                                {statuses.map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {s.charAt(0) + s.slice(1).toLowerCase()}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {loading ? (
                    <div className="p-4">
                        <ListSkeleton rows={4} />
                    </div>
                ) : rows.length === 0 ? (
                    <EmptyState
                        className="m-4 border-0"
                        icon={ReceiptText}
                        title="No transactions yet"
                        description="Once rides are paid for, every transaction will be listed here."
                        action={
                            <Button variant="outline" onClick={() => navigate("/dashboard")}>
                                Browse rides <ArrowRight />
                            </Button>
                        }
                    />
                ) : filtered.length === 0 ? (
                    <EmptyState className="m-4 border-0" icon={Search} title="No matching transactions" description="Try a different search or status filter." />
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-muted/40 hover:bg-muted/40">
                                <TableHead className="pl-4">Date</TableHead>
                                <TableHead>Transaction</TableHead>
                                <TableHead className="hidden sm:table-cell">Type</TableHead>
                                <TableHead className="hidden md:table-cell">Route</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="pr-4 text-right">Amount</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filtered.map((payment) => (
                                <TableRow key={payment.id}>
                                    <TableCell className="whitespace-nowrap pl-4 text-xs text-muted-foreground">
                                        {new Date(payment.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">{payment.transactionId}</TableCell>
                                    <TableCell className="hidden sm:table-cell">
                                        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                            {(payment.type || "PAYMENT").replace(/_/g, " ")}
                                        </span>
                                    </TableCell>
                                    <TableCell className="hidden text-sm md:table-cell">
                                        {payment.booking?.ride ? `${payment.booking.ride.source} → ${payment.booking.ride.destination}` : "—"}
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={payment.status} />
                                    </TableCell>
                                    <TableCell className="pr-4 text-right font-semibold">{money(payment.amount)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </div>
        </div>
    );
};

export default Payments;
