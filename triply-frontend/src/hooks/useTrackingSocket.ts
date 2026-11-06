import { useEffect, useRef, useState } from 'react';
import SockJS from 'sockjs-client';
import { Client } from '@stomp/stompjs';
import type { TrackingEvent } from '@/services/trackingService';
import { WS_URL } from '@/config';

export type SocketState = 'connecting' | 'live' | 'offline';

/**
 * Subscribes to live trip updates on /topic/track/{token}.
 * Uses its own connection so it also works for logged-out share-link viewers.
 */
export const useTrackingSocket = (token: string | undefined, onEvent: (e: TrackingEvent) => void) => {
    const [state, setState] = useState<SocketState>('connecting');
    const handler = useRef(onEvent);
    handler.current = onEvent;

    useEffect(() => {
        if (!token) return;
        setState('connecting');

        const authToken = localStorage.getItem('triply_token');
        const client = new Client({
            webSocketFactory: () => new SockJS(WS_URL),
            connectHeaders: authToken ? { Authorization: `Bearer ${authToken}` } : {},
            reconnectDelay: 3000,
            heartbeatIncoming: 10000,
            heartbeatOutgoing: 10000,
            onConnect: () => {
                setState('live');
                client.subscribe(`/topic/track/${token}`, (message) => {
                    try {
                        handler.current(JSON.parse(message.body));
                    } catch (e) {
                        console.error('Bad tracking event', e);
                    }
                });
            },
            onWebSocketClose: () => setState('offline'),
            onStompError: () => setState('offline'),
        });

        client.activate();
        return () => {
            client.deactivate();
        };
    }, [token]);

    return state;
};
