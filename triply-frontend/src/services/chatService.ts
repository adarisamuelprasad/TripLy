import axios from './axiosConfig';

export interface ChatMessage {
    id?: number;
    rideId: number;
    senderEmail: string;
    recipientEmail: string;
    content: string;
    timestamp: number;
}

export const chatService = {
    async getChatHistory(rideId: number, otherUserEmail: string): Promise<ChatMessage[]> {
        const response = await axios.get<ChatMessage[]>('/chat/history', {
            params: {
                rideId,
                otherUserEmail
            }
        });
        return response.data;
    }
};
