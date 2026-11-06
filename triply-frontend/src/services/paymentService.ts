import axios from './axiosConfig';
import { authService } from './authService';

const API_URL = 'http://localhost:8081/api/payments';

export const processPayment = async (bookingId: number, amount: number, paymentMethod: string) => {
    const user = authService.currentUser;
    if (!user) throw new Error("User not logged in");

    try {
        const response = await axios.post(`${API_URL}/process`, {
            bookingId,
            amount,
            paymentMethod,
            stripeToken: "tok_visa_mock" // Mock token
        });
        return response.data;
    } catch (error) {
        throw error;
    }
};

export const getPassengerHistory = async () => {
    const user = authService.currentUser;
    if (!user) return [];

    try {
        const response = await axios.get(`${API_URL}/history/passenger/${user.id}`);
        return response.data;
    } catch (error) {
        console.error("Error fetching history", error);
        return [];
    }
};

export const getDriverHistory = async () => {
    const user = authService.currentUser;
    if (!user) return [];

    try {
        const response = await axios.get(`${API_URL}/history/driver/${user.id}`);
        return response.data;
    } catch (error) {
        console.error("Error fetching driver history", error);
        return [];
    }
};

export interface PaymentReport {
    totalRevenue?: number;
    totalTransactions?: number;
    walletBalance?: number;
    totalEarnings?: number;
    totalSpent?: number;
    transactions?: any[];
    earningsHistory?: any[];
    bookings?: any[];
}

export const paymentService = {
    getReport: async (): Promise<PaymentReport> => {
        const user = authService.currentUser;
        if (!user) return {};

        try {
            const response = await axios.get(`${API_URL}/report`, {
                params: {
                    userId: user.id,
                    role: user.role
                }
            });
            return response.data;
        } catch (error) {
            console.error("Error fetching report", error);
            return {};
        }
    },

    confirmStripePayment: async (paymentIntentId: string) => {
        try {
            const response = await axios.post(`${API_URL}/confirm-stripe`, { paymentIntentId });
            return response.data;
        } catch (error) {
            throw error;
        }
    },

    /** Exports the user's payment transactions as a CSV file. */
    downloadReport: async () => {
        const report = await paymentService.getReport();
        const rows: any[] = report.transactions || report.earningsHistory || [];
        if (rows.length === 0) throw new Error("No transactions to export");

        const headers = Array.from(new Set(rows.flatMap(r => Object.keys(r).filter(k => typeof r[k] !== 'object' || r[k] === null))));
        const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const csv = [headers.join(','), ...rows.map(r => headers.map(h => escape(r[h])).join(','))].join('\n');

        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `triply-payments-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    },

    /** Exports a printable PDF summary of the user's payments. */
    downloadReportPdf: async () => {
        const report = await paymentService.getReport();
        const rows: any[] = report.transactions || report.earningsHistory || [];
        const { jsPDF } = await import('jspdf');
        const doc = new jsPDF();

        doc.setFontSize(18);
        doc.text('TripLy payment report', 14, 20);
        doc.setFontSize(10);
        doc.text(`Generated ${new Date().toLocaleString()}`, 14, 28);

        const total = report.totalEarnings ?? report.totalSpent ?? report.totalRevenue ?? 0;
        doc.setFontSize(12);
        doc.text(`Transactions: ${rows.length}`, 14, 40);
        doc.text(`Total: Rs. ${Number(total).toFixed(2)}`, 14, 48);

        let y = 62;
        doc.setFontSize(10);
        rows.forEach((r, i) => {
            if (y > 280) { doc.addPage(); y = 20; }
            const date = r.paymentDate || r.createdAt || r.date || '';
            const amount = Number(r.amount ?? 0).toFixed(2);
            doc.text(`${i + 1}. ${String(date).slice(0, 10)}   Rs. ${amount}   ${r.status ?? ''}   ${r.paymentMethod ?? ''}`, 14, y);
            y += 7;
        });

        doc.save(`triply-payments-${new Date().toISOString().slice(0, 10)}.pdf`);
    }
};
