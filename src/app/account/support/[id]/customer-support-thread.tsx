"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Message = {
  id: string;
  role: "CUSTOMER" | "ADMIN" | "SYSTEM";
  body: string;
  attachmentUrls: string[];
  createdAt: string;
};

type Ticket = {
  id: string;
  number: string;
  subject: string;
  status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
  messages: Message[];
};

const STATUS_LABEL: Record<Ticket["status"], string> = {
  OPEN: "Ждёт ответа менеджера",
  PENDING: "Менеджер уже подключился",
  RESOLVED: "Решено — но можно ответить",
  CLOSED: "Закрыто",
};

export function CustomerSupportThread({ ticket: initial }: { ticket: Ticket }) {
  const [ticket, setTicket] = useState(initial);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [ticket.messages.length]);

  useEffect(() => {
    const es = new EventSource(`/api/support/tickets/${ticket.id}/stream`);
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as
          | { type: "message"; message: Message }
          | { type: "status"; ticket: { status: Ticket["status"] } };
        if (data.type === "message") {
          setTicket((t) =>
            t.messages.some((m) => m.id === data.message.id)
              ? t
              : { ...t, messages: [...t.messages, data.message] }
          );
        }
        if (data.type === "status") {
          setTicket((t) => ({ ...t, status: data.ticket.status }));
        }
      } catch {}
    };
    return () => es.close();
  }, [ticket.id]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/support/tickets/${ticket.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = (await res.json()) as { message?: Message; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Ошибка");
      if (data.message) {
        const reply = data.message;
        setTicket((t) => ({
          ...t,
          messages: t.messages.some((m) => m.id === reply.id)
            ? t.messages
            : [...t.messages, reply],
        }));
        setBody("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Сетевая ошибка");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-border bg-card p-5">
        <h1 className="font-heading text-lg font-semibold">{ticket.subject}</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          <span className="font-mono">{ticket.number}</span> · {STATUS_LABEL[ticket.status]}
        </p>
      </div>

      <div className="flex h-[60vh] min-h-[400px] flex-col rounded-2xl border border-border bg-card">
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-secondary/20 p-4">
          {ticket.messages.map((m) => (
            <Bubble key={m.id} message={m} />
          ))}
        </div>
        {ticket.status === "CLOSED" ? (
          <p className="border-t border-border bg-muted/30 p-4 text-center text-sm text-muted-foreground">
            Тикет закрыт. Откройте новый через значок чата внизу справа.
          </p>
        ) : (
          <form onSubmit={send} className="flex items-end gap-2 border-t border-border p-3">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              maxLength={4000}
              placeholder="Сообщение… (Enter — отправить, Shift+Enter — перенос строки)"
              className="max-h-40 flex-1 resize-y rounded-xl border border-border bg-background p-2.5 text-sm"
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.altKey &&
                  !e.metaKey &&
                  !e.ctrlKey
                ) {
                  e.preventDefault();
                  void send(e as unknown as React.FormEvent);
                }
              }}
            />
            <Button type="submit" disabled={!body.trim() || sending} aria-label="Отправить" className="h-10 w-10 shrink-0 rounded-full p-0">
              <Send className="size-4" />
            </Button>
          </form>
        )}
        {error && (
          <p className="border-t border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">{error}</p>
        )}
      </div>
    </div>
  );
}

function Bubble({ message }: { message: Message }) {
  const isCustomer = message.role === "CUSTOMER";
  if (message.role === "SYSTEM") {
    return <p className="text-center text-xs text-muted-foreground">{message.body}</p>;
  }
  return (
    <div className={cn("flex", isCustomer ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-snug shadow-sm", isCustomer ? "bg-foreground text-background" : "bg-card text-foreground")}>
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <p className="mt-1 text-[10px] opacity-60">
          {new Date(message.createdAt).toLocaleString("ru-RU", {
            day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
          })}
        </p>
      </div>
    </div>
  );
}
