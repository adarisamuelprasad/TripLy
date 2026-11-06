import React, { useRef, useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { toast } from 'sonner';
import { Button } from "@/components/ui/button";
import { Download, CheckCircle2, Home, Receipt, Ticket, Loader2, SearchX, Copy } from "lucide-react";
import EmptyState from '@/components/common/EmptyState';
import { authService } from '@/services/authService';

const formatDate = (value: any) => {
    if (!value) return 'N/A';
    try {
        // Handle array format [yyyy, mm, dd, hh, mm]
        if (Array.isArray(value)) {
            const [y, m, d] = value;
            return new Date(y, m - 1, d).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
        }
        return new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) { return 'N/A'; }
};

const formatTime = (value: any) => {
    if (!value) return 'N/A';
    try {
        if (Array.isArray(value)) {
            const [, , , h, min] = value;
            return new Date(0, 0, 0, h, min).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return 'N/A'; }
};

/*
 * The ticket and invoice below are "paper" documents captured to PDF via html2canvas,
 * so they intentionally keep a fixed light palette regardless of the app theme.
 */
const PaymentSuccess = () => {
    const location = useLocation();
    const { amount, transactionId, ride, bookingId, bookingDetails, paymentMethod } = location.state || {};
    const payerName = bookingDetails?.passengerName || authService.currentUser?.name || 'Passenger';
    const methodLabel = paymentMethod === 'CASH' ? 'Cash to driver at pickup'
        : paymentMethod === 'CARD_DEMO' ? 'Card (demo, not charged)'
        : 'Card (Stripe)';
    const receiptRef = useRef<HTMLDivElement>(null);
    const ticketRef = useRef<HTMLDivElement>(null);
    const [downloading, setDownloading] = useState<'ticket' | 'invoice' | null>(null);

    const generatePDF = async (elementRef: React.RefObject<HTMLDivElement>, fileName: string) => {
        if (!elementRef.current) return;

        try {
            const canvas = await html2canvas(elementRef.current, { scale: 2, backgroundColor: '#ffffff' });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
            pdf.save(`${fileName}.pdf`);
            toast.success("Download started");
        } catch (err) {
            console.error("Failed to generate PDF", err);
            toast.error("Could not generate PDF. Please try again.");
        }
    };

    const download = async (kind: 'ticket' | 'invoice') => {
        setDownloading(kind);
        if (kind === 'ticket') {
            await generatePDF(ticketRef, `ticket_${bookingId || 'triply'}`);
        } else {
            await generatePDF(receiptRef, `invoice_${transactionId || bookingId || 'triply'}`);
        }
        setDownloading(null);
    };

    const copyTxn = () => {
        if (!transactionId) return;
        navigator.clipboard?.writeText(transactionId).then(
            () => toast.success("Transaction ID copied"),
            () => toast.error("Couldn't copy to clipboard"),
        );
    };

    if (!amount && !ride) {
        return (
            <div className="page-container py-16">
                <EmptyState
                    icon={SearchX}
                    title="No payment details found"
                    description="It looks like you reached this page without completing a payment."
                    action={
                        <Button asChild>
                            <Link to="/">Go home</Link>
                        </Button>
                    }
                />
            </div>
        );
    }

    const seats = bookingDetails?.seats || 1;
    const amountStr = amount ? Number(amount).toFixed(2) : '0.00';
    const perSeat = amount ? (Number(amount) / seats).toFixed(2) : '0.00';

    return (
        <div className="relative">
            <div className="hero-glow pointer-events-none absolute inset-x-0 top-0 h-80" />
            <div className="page-container relative py-10 sm:py-14">
                {/* Hero */}
                <div className="mx-auto mb-10 max-w-xl text-center animate-fade-in">
                    <div className="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center">
                        <span className="absolute inset-0 animate-ping rounded-full bg-success/20 [animation-iteration-count:2]" />
                        <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-success/15 ring-8 ring-success/5">
                            <CheckCircle2 className="h-10 w-10 text-success" />
                        </span>
                    </div>
                    <h1 className="font-display text-3xl font-bold text-foreground sm:text-4xl">Payment successful</h1>
                    <p className="mt-3 text-muted-foreground sm:text-lg">
                        Your seat is reserved. We've generated your ticket and tax invoice below. Safe travels!
                    </p>

                    <div className="mt-6 inline-flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-xl border border-border bg-card px-5 py-3 text-sm shadow-soft">
                        <span className="text-muted-foreground">
                            Paid <span className="font-semibold text-foreground">₹{amountStr}</span>
                        </span>
                        <span className="hidden h-4 w-px bg-border sm:block" />
                        <span className="text-muted-foreground">
                            Booking <span className="font-mono font-semibold text-foreground">#{bookingId || 'PENDING'}</span>
                        </span>
                        {transactionId && (
                            <>
                                <span className="hidden h-4 w-px bg-border sm:block" />
                                <button onClick={copyTxn} className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground hover:text-foreground" title="Copy transaction ID">
                                    {transactionId} <Copy className="h-3 w-3" />
                                </button>
                            </>
                        )}
                    </div>
                </div>

                <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[380px_1fr] lg:items-start">
                    {/* Ticket */}
                    <section>
                        <div className="mb-3 flex items-center justify-between gap-3">
                            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
                                <Ticket className="h-5 w-5 text-primary" /> Your ticket
                            </h2>
                            <Button onClick={() => download('ticket')} variant="outline" size="sm" disabled={downloading !== null}>
                                {downloading === 'ticket' ? <Loader2 className="animate-spin" /> : <Download />} Download
                            </Button>
                        </div>

                        <div ref={ticketRef} className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-elevated">
                            <div className="bg-indigo-600 px-6 py-5 text-white">
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-200">Boarding pass</p>
                                <h3 className="mt-1 text-2xl font-bold tracking-tight">TripLy</h3>
                            </div>

                            <div className="space-y-5 p-6">
                                <div className="flex items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">From</p>
                                        <p className="truncate text-lg font-bold">{ride?.source || 'N/A'}</p>
                                    </div>
                                    <div className="min-w-0 text-right">
                                        <p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">To</p>
                                        <p className="truncate text-lg font-bold">{ride?.destination || 'N/A'}</p>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">Date</p>
                                        <p className="font-semibold">{formatDate(ride?.departureTime)}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">Time</p>
                                        <p className="font-semibold">{formatTime(ride?.departureTime)}</p>
                                    </div>
                                </div>
                            </div>

                            {/* Perforation */}
                            <div className="relative h-6">
                                <span className="absolute -left-3 top-0 h-6 w-6 rounded-full bg-background" />
                                <span className="absolute -right-3 top-0 h-6 w-6 rounded-full bg-background" />
                                <div className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-slate-200" />
                            </div>

                            <div className="flex items-center justify-between gap-4 px-6 pb-4 pt-2">
                                <div>
                                    <p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">Passengers</p>
                                    <p className="font-bold">{seats} seat{seats > 1 ? 's' : ''}</p>
                                </div>
                                <div className="text-right">
                                    <p className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">Booking ID</p>
                                    <p className="font-mono font-semibold">#{bookingId || 'PENDING'}</p>
                                </div>
                            </div>

                            <div className="flex items-center justify-between gap-4 border-t border-slate-100 bg-slate-50 px-6 py-4">
                                <div
                                    className="h-8 w-40"
                                    style={{ backgroundImage: 'repeating-linear-gradient(90deg, #0f172a 0 2px, transparent 2px 4px, #0f172a 4px 5px, transparent 5px 8px)' }}
                                />
                                <span className="text-xs text-slate-500">Valid for one ride</span>
                            </div>
                        </div>
                    </section>

                    {/* Invoice */}
                    <section className="min-w-0">
                        <div className="mb-3 flex items-center justify-between gap-3">
                            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
                                <Receipt className="h-5 w-5 text-primary" /> Invoice
                            </h2>
                            <Button onClick={() => download('invoice')} variant="outline" size="sm" disabled={downloading !== null}>
                                {downloading === 'invoice' ? <Loader2 className="animate-spin" /> : <Download />} Download
                            </Button>
                        </div>

                        <div className="overflow-x-auto rounded-2xl shadow-elevated">
                            <div ref={receiptRef} className="min-w-[520px] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900">
                                <div className="flex items-start justify-between border-b border-slate-100 p-6 sm:p-8">
                                    <div>
                                        <h3 className="flex items-center gap-2 text-xl font-bold tracking-tight">
                                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">T</span>
                                            TripLy
                                        </h3>
                                        <p className="mt-1 text-sm text-slate-500">Ride sharing · portfolio demo</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Invoice</p>
                                        <p className="mt-1 font-semibold">#INV-{transactionId?.substring(0, 8) || bookingId || '0000'}</p>
                                        <p className="text-sm text-slate-500">{new Date().toLocaleDateString()}</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-8 p-6 sm:p-8">
                                    <div>
                                        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Billed to</h4>
                                        <p className="text-sm font-semibold">{payerName}</p>
                                        <p className="text-sm text-slate-500">Payment method: {methodLabel}</p>
                                    </div>
                                    <div className="text-right">
                                        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">From</h4>
                                        <p className="text-sm font-semibold">TripLy</p>
                                        <p className="text-sm text-slate-500">
                                            Portfolio demo project<br />
                                            Not a registered business
                                        </p>
                                    </div>
                                </div>

                                <div className="px-6 sm:px-8">
                                    <table className="w-full border-y border-slate-200 text-left text-sm">
                                        <thead>
                                            <tr className="text-slate-500">
                                                <th className="py-3 font-medium">Description</th>
                                                <th className="py-3 text-right font-medium">Qty</th>
                                                <th className="py-3 text-right font-medium">Price</th>
                                                <th className="py-3 text-right font-medium">Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            <tr>
                                                <td className="py-4">
                                                    <p className="font-medium">Ride fare</p>
                                                    <p className="text-xs text-slate-500">{ride?.source} to {ride?.destination} ({ride?.distanceKm || 'Standard'} km)</p>
                                                </td>
                                                <td className="py-4 text-right">{seats}</td>
                                                <td className="py-4 text-right">₹{perSeat}</td>
                                                <td className="py-4 text-right font-medium">₹{amountStr}</td>
                                            </tr>
                                            <tr>
                                                <td className="py-4">
                                                    <p className="font-medium">Platform fee</p>
                                                    <p className="text-xs text-slate-500">Service charge</p>
                                                </td>
                                                <td className="py-4 text-right">1</td>
                                                <td className="py-4 text-right">₹0.00</td>
                                                <td className="py-4 text-right font-medium">₹0.00</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>

                                <div className="flex justify-end p-6 sm:p-8">
                                    <div className="w-1/2 space-y-2.5 text-sm">
                                        <div className="flex justify-between text-slate-500">
                                            <span>Subtotal</span>
                                            <span>₹{amountStr}</span>
                                        </div>
                                        <div className="flex justify-between text-slate-500">
                                            <span>Tax (0%)</span>
                                            <span>₹0.00</span>
                                        </div>
                                        <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold">
                                            <span>Total</span>
                                            <span>₹{amountStr}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="relative flex items-center justify-between overflow-hidden border-t border-slate-100 bg-slate-50 p-6">
                                    <div className="pointer-events-none absolute right-10 top-2 rotate-[-12deg] rounded-lg border-4 border-emerald-600 px-4 py-1 text-5xl font-black uppercase text-emerald-600 opacity-10">
                                        Paid
                                    </div>
                                    <div className="text-xs text-slate-500">
                                        <p>Thank you for riding with TripLy.</p>
                                        <p>For support, contact support@triply.com</p>
                                    </div>
                                    <div className="font-mono text-xs text-slate-500">Auth: {transactionId || 'TXN_SUCCESS'}</div>
                                </div>
                            </div>
                        </div>
                    </section>
                </div>

                <div className="mt-12 flex flex-col justify-center gap-3 sm:flex-row">
                    <Button asChild size="lg">
                        <Link to="/">
                            <Home /> Back to home
                        </Link>
                    </Button>
                    <Button asChild size="lg" variant="outline">
                        <Link to="/history">
                            <Receipt /> Payment history
                        </Link>
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default PaymentSuccess;
