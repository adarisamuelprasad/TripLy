import { useEffect, useState } from 'react';
import SockJS from 'sockjs-client';
import { Client } from '@stomp/stompjs';
import { authService } from '@/services/authService';
import { toast } from 'sonner';

let globalStompClient: Client | null = null;

export const useWebSockets = () => {
    const [client, setClient] = useState<Client | null>(globalStompClient);

    useEffect(() => {
        if (!authService.isLoggedIn()) return;

        const user = authService.currentUser;
        if (!user) return;

        if (!globalStompClient) {
            console.log('Initializing WebSocket Connection on port 8081...');
            try {
                const socket = new SockJS('http://localhost:8081/ws');
                const newClient = new Client({
                    webSocketFactory: () => socket,
                    onConnect: () => {
                        console.log('Connected to WebSocket successfully');
                        globalStompClient = newClient;
                        setClient(newClient);

                        newClient.subscribe(`/user/${user.email}/queue/notifications`, (message) => {
                            try {
                                const notification = JSON.parse(message.body);
                                toast(notification.message || 'New update!', {
                                    description: notification.type?.replace('_', ' ') || 'Notification',
                                });
                                // Dispatch custom event for notification update
                                window.dispatchEvent(new CustomEvent('triply_notification', { detail: notification }));
                            } catch (e) {
                                console.error('Error parsing notification:', e);
                            }
                        });
                    },
                    onStompError: (frame) => {
                        console.error('Stomp error:', frame.headers['message']);
                    },
                    onWebSocketError: (event) => {
                        console.error('WebSocket error:', event);
                    },
                });

                newClient.activate();
                globalStompClient = newClient;
            } catch (error) {
                console.error('Failed to initialize WebSocket:', error);
            }
        } else {
            setClient(globalStompClient);
        }
    }, []);

    return client;
};
