/**
 * Where the Spring Boot backend lives. Set VITE_API_URL at build time
 * (e.g. https://triply-api.onrender.com); defaults to the local dev server.
 */
export const API_ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:8081').replace(/\/+$/, '');

/** REST base, e.g. https://triply-api.onrender.com/api */
export const API_URL = `${API_ORIGIN}/api`;

/** SockJS/STOMP endpoint. */
export const WS_URL = `${API_ORIGIN}/ws`;
