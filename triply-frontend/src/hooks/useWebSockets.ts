import { useEffect, useState } from 'react';
import SockJS from 'sockjs-client';
import { Client } from '@stomp/stompjs';
import { authService } from '@/services/authService';
import { WS_URL } from '@/config';
import { toast } from 'sonner';

let globalStompClient: Client | null = null;

/**
 * One shared, authenticated STOMP connection per tab. The JWT goes in the
 * CONNECT frame so the server knows who we are; personal notifications then
 * arrive on /user/queue/notifications.
 */
export const useWebSockets = () => {
    const [client, setClient] = useState<Client | null>(globalStompClient);

    useEffect(() => {
        if (!authService.isLoggedIn() || !authService.currentUser) return;
        if (globalStompClient) {
            setClient(globalStompClient);
            return;
        }

        const token = localStorage.getItem('triply_token');
        const newClient = new Client({
            // A fresh SockJS socket per attempt, so automatic reconnects work.
            webSocketFactory: () => new SockJS(WS_URL),
            connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
            reconnectDelay: 5000,
            heartbeatIncoming: 20000,
            heartbeatOutgoing: 20000,
            onConnect: () => {
                setClient(newClient);
                newClient.subscribe('/user/queue/notifications', (message) => {
                    try {
                        const notification = JSON.parse(message.body);
                        // Announcements carry their own title; everything else is labelled by its type.
                        const isAnnouncement = notification.type === 'ANNOUNCEMENT' && notification.data?.title;
                        toast(isAnnouncement ? notification.data.title : notification.message || 'New update!', {
                            description: isAnnouncement ? notification.message : notification.type?.replace(/_/g, ' ') || 'Notification',
                        });
                        window.dispatchEvent(new CustomEvent('triply_notification', { detail: notification }));
                    } catch (e) {
                        console.error('Error parsing notification:', e);
                    }
                });
            },
            onStompError: (frame) => console.error('Stomp error:', frame.headers['message']),
        });

        newClient.activate();
        globalStompClient = newClient;
    }, []);

    return client;
};

/** Close the shared connection so the next user on this tab gets their own. */
export const disconnectWebSockets = () => {
    globalStompClient?.deactivate();
    globalStompClient = null;
};

// Logging out (or switching demo accounts) must drop the old user's socket.
authService.subscribe((user) => {
    if (!user) disconnectWebSockets();
});
