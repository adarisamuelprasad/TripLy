import axios from 'axios';
import { API_URL } from '@/config';

// Set default base URL for the backend
axios.defaults.baseURL = API_URL;

// Add auth token to all requests
axios.interceptors.request.use(
    (config) => {
        // Get token directly from localStorage to avoid circular dependency
        const token = localStorage.getItem('triply_token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Handle 401 errors globally
axios.interceptors.response.use(
    (response) => response,
    (error) => {
        const url: string = error.config?.url || '';
        // A failed sign-in is a 401 too: let the form show "Invalid credentials" instead of reloading
        // the page (which wiped the message). Only an expired session sends people back to sign in.
        const isAuthCall = url.includes('/auth/');
        if (error.response?.status === 401 && !isAuthCall && localStorage.getItem('triply_token')) {
            localStorage.removeItem('triply_token');
            localStorage.removeItem('triply_user');
            const back = window.location.pathname + window.location.search;
            window.location.href = `/login?redirect=${encodeURIComponent(back)}`;
        }
        return Promise.reject(error);
    }
);

export default axios;
