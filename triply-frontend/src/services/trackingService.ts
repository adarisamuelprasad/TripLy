import axios from './axiosConfig';
import { API_URL } from '@/config';

const API = API_URL;

export type TripStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type TrackingViewer = 'DRIVER' | 'PASSENGER' | 'PUBLIC';

/** Backend LocalDateTime may arrive as an ISO string or a [y, m, d, h, min, s] array. */
export type ApiDate = string | number[] | null | undefined;

export interface TrackingSnapshot {
    rideId: number;
    viewer: TrackingViewer;
    status: TripStatus;
    source: string;
    destination: string;
    sourceLat?: number | null;
    sourceLng?: number | null;
    destLat?: number | null;
    destLng?: number | null;
    distanceKm?: number | null;
    departureTime?: ApiDate;
    startedAt?: ApiDate;
    completedAt?: ApiDate;
    currentLat?: number | null;
    currentLng?: number | null;
    heading?: number | null;
    speed?: number | null;
    lastLocationAt?: ApiDate;
    shareToken?: string;
    vehicle?: { model?: string; plate?: string; image?: string };
    driver?: { name?: string; phone?: string };
    passengers?: { name: string; phone?: string; seats: number; status: string }[];
}

/** Pushed on /topic/track/{shareToken} whenever the trip changes. */
export interface TrackingEvent {
    type: 'LOCATION' | 'STATUS';
    rideId: number;
    status: TripStatus;
    lat?: number | null;
    lng?: number | null;
    heading?: number | null;
    speed?: number | null;
    lastLocationAt?: ApiDate;
    startedAt?: ApiDate;
    completedAt?: ApiDate;
    timestamp: number;
}

export const parseApiDate = (value: ApiDate): Date | null => {
    if (!value) return null;
    if (Array.isArray(value)) {
        const [y, m, d, h = 0, min = 0, s = 0] = value;
        return new Date(y, m - 1, d, h, min, s);
    }
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
};

export const shareUrlFor = (token: string) => `${window.location.origin}/share/${token}`;

export const trackingService = {
    async getTracking(rideId: number | string): Promise<TrackingSnapshot> {
        const { data } = await axios.get(`${API}/tracking/rides/${rideId}`);
        return data;
    },

    async getSharedTrip(token: string): Promise<TrackingSnapshot> {
        const { data } = await axios.get(`${API}/public/track/${encodeURIComponent(token)}`);
        return data;
    },

    async getStatuses(rideIds: number[]): Promise<Record<number, TripStatus>> {
        if (rideIds.length === 0) return {};
        const { data } = await axios.get(`${API}/tracking/status`, { params: { rideIds: rideIds.join(',') } });
        return data;
    },

    async startTrip(rideId: number): Promise<TrackingSnapshot> {
        const { data } = await axios.post(`${API}/tracking/rides/${rideId}/start`);
        return data;
    },

    async completeTrip(rideId: number): Promise<TrackingSnapshot> {
        const { data } = await axios.post(`${API}/tracking/rides/${rideId}/complete`);
        return data;
    },

    async resetShareLink(rideId: number): Promise<TrackingSnapshot> {
        const { data } = await axios.post(`${API}/tracking/rides/${rideId}/share/reset`);
        return data;
    },

    async sendLocation(rideId: number, loc: { lat: number; lng: number; heading?: number | null; speed?: number | null }) {
        const { data } = await axios.post(`${API}/tracking/rides/${rideId}/location`, loc);
        return data as TrackingEvent;
    },
};
