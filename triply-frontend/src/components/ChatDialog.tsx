import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Send, MessageSquare } from "lucide-react";
import { useWebSockets } from "@/hooks/useWebSockets";
import { chatService, ChatMessage } from "@/services/chatService";
import { authService } from "@/services/authService";
import { cn } from "@/lib/utils";

interface ChatDialogProps {
    isOpen: boolean;
    onClose: () => void;
    rideId: number;
    recipientEmail: string;
    recipientName: string;
}

const dayLabel = (d: Date) => {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return "Today";
    if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
    return d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
};

export const ChatDialog = ({ isOpen, onClose, rideId, recipientEmail, recipientName }: ChatDialogProps) => {
    const client = useWebSockets();
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [messageInput, setMessageInput] = useState("");
    const [isTyping, setIsTyping] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const currentUser = authService.currentUser;

    // Fetch Chat History
    useEffect(() => {
        if (isOpen && rideId && recipientEmail) {
            const loadHistory = async () => {
                try {
                    const history = await chatService.getChatHistory(rideId, recipientEmail);
                    setMessages(history);
                } catch (e) {
                    console.error("Failed to load chat history", e);
                }
            };
            loadHistory();
        }
    }, [isOpen, rideId, recipientEmail]);

    // WebSocket Subscriber for Messages
    useEffect(() => {
        if (!client || !isOpen) return;

        const subscription = client.subscribe(`/user/queue/messages`, (message) => {
            try {
                const msg = JSON.parse(message.body) as ChatMessage;
                if (msg.rideId === rideId && (msg.senderEmail === recipientEmail || msg.senderEmail === currentUser?.email)) {
                    setMessages(prev => {
                        if (prev.some(m => m.timestamp === msg.timestamp && m.content === msg.content)) return prev;
                        return [...prev, msg];
                    });
                }
            } catch (e) {
                console.error("Failed to parse message payload", e);
            }
        });

        return () => {
            subscription.unsubscribe();
        };
    }, [client, isOpen, rideId, recipientEmail, currentUser]);

    // WebSocket Subscriber for Typing indicators
    useEffect(() => {
        if (!client || !isOpen) return;

        let typingTimer: NodeJS.Timeout;

        const subscription = client.subscribe(`/user/queue/typing`, (message) => {
            try {
                const event = JSON.parse(message.body);
                if (event.rideId === rideId && event.senderEmail === recipientEmail) {
                    setIsTyping(true);
                    clearTimeout(typingTimer);
                    typingTimer = setTimeout(() => {
                        setIsTyping(false);
                    }, 3000);
                }
            } catch (e) {
                console.error("Failed to parse typing event", e);
            }
        });

        return () => {
            subscription.unsubscribe();
            clearTimeout(typingTimer);
        };
    }, [client, isOpen, rideId, recipientEmail]);

    // Auto Scroll to Bottom
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
        }
    }, [messages, isTyping]);

    const handleSendMessage = (e: React.FormEvent) => {
        e.preventDefault();
        if (!client || !messageInput.trim()) return;

        const payload = {
            rideId,
            recipientEmail,
            content: messageInput.trim()
        };

        client.publish({
            destination: "/app/chat.sendMessage",
            body: JSON.stringify(payload)
        });

        setMessageInput("");
    };

    const handleKeyDown = (e: React.ChangeEvent<HTMLInputElement>) => {
        setMessageInput(e.target.value);
        if (!client) return;

        client.publish({
            destination: "/app/chat.typing",
            body: JSON.stringify({
                recipientEmail,
                isTyping: true,
                rideId
            })
        });
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex h-[min(620px,90vh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[460px]">
                {/* Header */}
                <DialogHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border px-5 py-4 pr-12 text-left">
                    <div className="relative">
                        <Avatar className="h-10 w-10">
                            <AvatarImage src={`https://api.dicebear.com/9.x/initials/svg?seed=${recipientName || "User"}`} />
                            <AvatarFallback>{(recipientName || "U").charAt(0)}</AvatarFallback>
                        </Avatar>
                        <span className={cn(
                            "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-background",
                            client ? "bg-success" : "bg-muted-foreground",
                        )} />
                    </div>
                    <div className="min-w-0">
                        <DialogTitle className="truncate text-base font-semibold">{recipientName}</DialogTitle>
                        <DialogDescription className="text-xs">
                            {isTyping ? <span className="text-primary">typing…</span> : `Ride #${rideId} · ${client ? "Connected" : "Connecting…"}`}
                        </DialogDescription>
                    </div>
                </DialogHeader>

                {/* Messages Body */}
                <div className="flex-1 overflow-y-auto bg-muted/30 px-4 py-5">
                    {messages.length === 0 ? (
                        <div className="flex h-full flex-col items-center justify-center text-center">
                            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                                <MessageSquare className="h-6 w-6" />
                            </div>
                            <p className="text-sm font-medium text-foreground">Start the conversation</p>
                            <p className="mt-1 max-w-[240px] text-xs text-muted-foreground">
                                Coordinate pickup points, timing or luggage with {recipientName?.split(" ")[0] || "them"}.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            {messages.map((msg, idx) => {
                                const isMe = msg.senderEmail === currentUser?.email;
                                const date = new Date(msg.timestamp);
                                const prev = messages[idx - 1];
                                const showDay = !prev || new Date(prev.timestamp).toDateString() !== date.toDateString();
                                const grouped = prev && prev.senderEmail === msg.senderEmail && !showDay;
                                return (
                                    <div key={idx}>
                                        {showDay && (
                                            <div className="my-3 flex justify-center">
                                                <span className="rounded-full bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-sm">
                                                    {dayLabel(date)}
                                                </span>
                                            </div>
                                        )}
                                        <div className={cn("flex", isMe ? "justify-end" : "justify-start", !grouped && "mt-3")}>
                                            <div
                                                className={cn(
                                                    "max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-sm",
                                                    isMe
                                                        ? "bg-primary text-primary-foreground"
                                                        : "border border-border bg-card text-foreground",
                                                    !grouped && (isMe ? "rounded-br-md" : "rounded-bl-md"),
                                                )}
                                            >
                                                <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                                                <span className={cn(
                                                    "mt-0.5 block text-right text-[10px]",
                                                    isMe ? "text-primary-foreground/70" : "text-muted-foreground",
                                                )}>
                                                    {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Typing Animation */}
                    {isTyping && (
                        <div className="mt-3 flex justify-start">
                            <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-border bg-card px-4 py-3 shadow-sm">
                                {[0, 150, 300].map(d => (
                                    <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d}ms` }} />
                                ))}
                            </div>
                        </div>
                    )}
                    <div ref={scrollRef} />
                </div>

                {/* Composer */}
                <form onSubmit={handleSendMessage} className="flex items-center gap-2 border-t border-border bg-card p-3">
                    <Input
                        placeholder="Write a message…"
                        value={messageInput}
                        onChange={handleKeyDown}
                        className="h-11 flex-1 rounded-full bg-muted/40 px-4"
                        autoFocus
                        aria-label="Message"
                    />
                    <Button
                        type="submit"
                        size="icon"
                        className="h-11 w-11 shrink-0 rounded-full"
                        disabled={!messageInput.trim() || !client}
                        aria-label="Send message"
                    >
                        <Send className="h-4 w-4" />
                    </Button>
                </form>
            </DialogContent>
        </Dialog>
    );
};
