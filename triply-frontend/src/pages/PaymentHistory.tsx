import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, IndianRupee, Receipt, Search, CalendarClock, ReceiptText } from 'lucide-react';
import { getPassengerHistory, getDriverHistory } from '../services/paymentService';
import { authService } from '../services/authService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import PageHeader from '@/components/common/PageHeader';
import StatCard from '@/components/common/StatCard';
import StatusBadge from '@/components/common/StatusBadge';
import EmptyState from '@/components/common/EmptyState';
import { ListSkeleton } from '@/components/common/LoadingState';
import { toast } from 'sonner';

const money = (n: number) => `₹${(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PaymentHistory = () => {
    const [transactions, setTransactions] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('ALL');
    const isDriver = ['DRIVER', 'ROLE_DRIVER'].includes(authService.currentUser?.role || '');

    useEffect(() => {
        const fetchHistory = async () => {
            const user = authService.currentUser;
            if (!user) {
                setLoading(false);
                return;
            }

            try {
                let data = [];
                if (user.role === 'DRIVER' || user.role === 'ROLE_DRIVER') {
                    data = await getDriverHistory();
                } else {
                    data = await getPassengerHistory();
                }
                setTransactions(Array.isArray(data) ? data : []);
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetchHistory();
    }, []);

    const statuses = useMemo(
        () => Array.from(new Set(transactions.map((t) => t.status).filter(Boolean))) as string[],
        [transactions],
    );

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return transactions.filter((tx) => {
            if (status !== 'ALL' && tx.status !== status) return false;
            if (!q) return true;
            return [tx.transactionId, tx.booking?.id, tx.booking?.ride?.source, tx.booking?.ride?.destination]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q));
        });
    }, [transactions, query, status]);

    const total = transactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
    const latest = transactions
        .map((t) => new Date(t.createdAt))
        .filter((d) => !isNaN(d.getTime()))
        .sort((a, b) => b.getTime() - a.getTime())[0];

    const exportCsv = () => {
        if (filtered.length === 0) {
            toast.error("Nothing to export");
            return;
        }
        const header = ['Transaction ID', 'Date', 'Booking', 'Status', 'Amount'];
        const rows = filtered.map((tx) => [
            tx.transactionId,
            new Date(tx.createdAt).toISOString(),
            tx.booking?.id ?? '',
            tx.status,
            Number(tx.amount || 0).toFixed(2),
        ]);
        const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'payment_history.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="page-container py-8 sm:py-10">
            <PageHeader
                icon={Receipt}
                eyebrow="Payments"
                title="Payment history"
                description={isDriver ? "Every payout you've received for your rides." : "Every payment you've made for your bookings."}
                actions={
                    <Button variant="outline" onClick={exportCsv} disabled={loading}>
                        <Download /> Export CSV
                    </Button>
                }
            />

            <div className="mb-6 grid gap-4 sm:grid-cols-3">
                <StatCard label={isDriver ? "Total received" : "Total paid"} value={money(total)} icon={IndianRupee} tone="success" />
                <StatCard label="Transactions" value={transactions.length} icon={ReceiptText} tone="primary" />
                <StatCard
                    label="Last payment"
                    value={latest ? latest.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                    icon={CalendarClock}
                    tone="info"
                />
            </div>

            <div className="surface overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:max-w-xs">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search transaction, booking or city"
                            className="pl-9"
                        />
                    </div>
                    <Select value={status} onValueChange={setStatus}>
                        <SelectTrigger className="w-full sm:w-44">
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

                {loading ? (
                    <div className="p-4">
                        <ListSkeleton rows={5} />
                    </div>
                ) : transactions.length === 0 ? (
                    <EmptyState
                        className="m-4 border-0"
                        icon={Receipt}
                        title="No transactions yet"
                        description="Payments will appear here once you book and pay for a ride."
                        action={
                            <Button asChild>
                                <Link to="/dashboard">Find a ride</Link>
                            </Button>
                        }
                    />
                ) : filtered.length === 0 ? (
                    <EmptyState className="m-4 border-0" icon={Search} title="No matching transactions" description="Try a different search term or status." />
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-muted/40 hover:bg-muted/40">
                                <TableHead className="pl-4">Transaction</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>Booking</TableHead>
                                <TableHead className="hidden md:table-cell">Method</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="pr-4 text-right">Amount</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filtered.map((tx) => (
                                <TableRow key={tx.id}>
                                    <TableCell className="pl-4 font-mono text-xs text-muted-foreground">{tx.transactionId}</TableCell>
                                    <TableCell className="whitespace-nowrap text-sm">{new Date(tx.createdAt).toLocaleDateString()}</TableCell>
                                    <TableCell className="text-sm font-medium">#{tx.booking?.id || 'N/A'}</TableCell>
                                    <TableCell className="hidden text-sm text-muted-foreground md:table-cell">Card •••• 4242</TableCell>
                                    <TableCell>
                                        <StatusBadge status={tx.status} />
                                    </TableCell>
                                    <TableCell className="pr-4 text-right font-semibold">{money(Number(tx.amount))}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </div>
        </div>
    );
};

export default PaymentHistory;
