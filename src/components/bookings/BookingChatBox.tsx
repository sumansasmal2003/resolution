"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, MessageSquare, Send } from "lucide-react";

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: string;
}

interface BookingChatBoxProps {
  bookingId: string;
  title?: string;
}

export function BookingChatBox({
  bookingId,
  title = "Booking Conversation",
}: BookingChatBoxProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const loadMessages = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch(`/api/v1/bookings/${bookingId}/messages`);
        const json = await res.json();
        if (res.ok && json.success) {
          setMessages(json.data.messages);
          setCurrentUserId(json.data.currentUserId);
          setIsReadOnly(json.data.isReadOnly);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [bookingId]
  );

  useEffect(() => {
    loadMessages(false);
    const interval = setInterval(() => loadMessages(true), 8000);
    return () => clearInterval(interval);
  }, [loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || sending || isReadOnly) return;

    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/bookings/${bookingId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not send message.");
        return;
      }
      setMessages((prev) => [...prev, json.data.message]);
      setText("");
    } catch {
      setError("Network error while sending message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50">
      <div className="flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-2.5 rounded-t-xl">
        <span className="flex items-center gap-2 text-xs font-bold text-zinc-900">
          <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
          {title}
        </span>
        {isReadOnly && (
          <span className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-500">
            Archived
          </span>
        )}
      </div>

      <div className="max-h-60 space-y-2.5 overflow-y-auto p-3.5">
        {loading ? (
          <div className="flex items-center justify-center py-6 text-xs text-zinc-500">
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-400">
            No messages yet. Coordinate arrival timing or instructions here.
          </p>
        ) : (
          messages.map((m) => {
            const isMine = m.senderId === currentUserId;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
              >
                <span className="mb-0.5 px-1 text-[10px] font-semibold text-zinc-500">
                  {isMine ? "You" : `${m.senderName} (${m.senderRole.replace("_", " ")})`}
                </span>
                <div
                  className={`max-w-[82%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    isMine
                      ? "bg-blue-600 text-white"
                      : "border border-zinc-200 bg-white text-zinc-800"
                  }`}
                >
                  {m.text}
                </div>
                <span className="mt-0.5 px-1 text-[10px] text-zinc-400">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <p className="px-3.5 pb-2 text-xs font-medium text-red-600">{error}</p>
      )}

      {!isReadOnly && (
        <form
          onSubmit={handleSend}
          className="flex items-center gap-2 border-t border-zinc-200 bg-white p-2.5 rounded-b-xl"
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a message..."
            className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {sending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Send
          </button>
        </form>
      )}
    </div>
  );
}
