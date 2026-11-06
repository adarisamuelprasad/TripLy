import axios from './axiosConfig';
import { API_URL } from '@/config';

const API_BASE = `${API_URL}/auth`;

interface LoginRequest {
    email: string;
    password: string;
}

interface RegisterRequest {
    email: string;
    password: string;
    name: string;
    phone: string;
    role: 'DRIVER' | 'PASSENGER';
    vehicleModel?: string;
    licensePlate?: string;
    capacity?: number;
    acAvailable?: boolean;
    sunroofAvailable?: boolean;
    imageUrl?: string;
}

interface AuthResponse {
    token: string;
    type: string;
    id: number;
    email: string;
    role: string;
    name: string;
    phone: string;
}

/** The backend wraps auth responses as { success, message, data }. */
interface ApiEnvelope<T> {
    success?: boolean;
    message?: string;
    data?: T;
}

const unwrap = <T,>(body: ApiEnvelope<T> | T): T => {
    const envelope = body as ApiEnvelope<T>;
    const data = envelope && typeof envelope === 'object' && 'data' in envelope ? envelope.data : (body as T);
    if (!data || !(data as any).token) throw new Error(envelope?.message || 'Unexpected response from server');
    return data as T;
};

export const authService = {
    currentUser: null as AuthResponse | null,

    init() {
        const stored = localStorage.getItem('triply_user');
        const token = localStorage.getItem('triply_token');
        if (stored && token) {
            this.currentUser = JSON.parse(stored);
        }
    },

    listeners: [] as ((user: AuthResponse | null) => void)[],

    subscribe(listener: (user: AuthResponse | null) => void) {
        this.listeners.push(listener);
        // Call immediately with current state
        listener(this.currentUser);
        return () => {
            this.listeners = this.listeners.filter(l => l !== listener);
        };
    },

    notify() {
        this.listeners.forEach(l => l(this.currentUser));
    },

    async login(email: string, password: string): Promise<AuthResponse> {
        const response = await axios.post<ApiEnvelope<AuthResponse>>(`${API_BASE}/login`, { email, password });
        const data = unwrap(response.data);
        localStorage.setItem('triply_token', data.token);
        localStorage.setItem('triply_user', JSON.stringify(data));
        this.currentUser = data;
        this.notify();
        return data;
    },

    async register(payload: RegisterRequest): Promise<AuthResponse> {
        const response = await axios.post<ApiEnvelope<AuthResponse>>(`${API_BASE}/register`, payload);
        const data = unwrap(response.data);
        localStorage.setItem('triply_token', data.token);
        localStorage.setItem('triply_user', JSON.stringify(data));
        this.currentUser = data;
        this.notify();
        return data;
    },

    logout() {
        localStorage.removeItem('triply_token');
        localStorage.removeItem('triply_user');
        this.currentUser = null;
        this.notify();
    },

    isLoggedIn(): boolean {
        return !!this.currentUser;
    },

    getToken(): string | null {
        return localStorage.getItem('triply_token');
    },

    async updatePassword(data: any) {
        return await axios.put(`${API_URL}/user/password`, data);
    }
};

// Initialize auth service
authService.init();
