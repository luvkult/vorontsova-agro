"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { useAuthStatus } from "@/lib/auth-status-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

const GUEST_KEY = "alex:support:guest";

type GuestIdentity = { ticketId: string; email: string; token: string } | null;

function loadGuestIdentity(): GuestIdentity {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY) || "null");
  } catch {
    return null;
  }
}

function saveGuestIdentity(value: GuestIdentity) {
  if (typeof window === "undefined") return;
  if (value) {
    localStorage.setItem(GUEST_KEY, JSON.stringify(value));
  } else {
    localStorage.removeItem(GUEST_KEY);
  }
}

export function SupportThread() {
  const authed = useAuthStatus((s) => s.authed);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guestIdentity, setGuestIdentity] = useState<GuestIdentity>(null);

  // Initial load. For authed users, fetch latest open ticket; if none, show
  // empty intro form. For guests, only show intro form unless we already have
  // a ticket id stashed in localStorage (returning user).
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    if (authed) {
      fetch("/api/support/tickets")
        .then((r) => r.json())
        .then(async (data: { tickets: Array<{ id: string; status: Ticket["status"] }> }) => {
          if (cancelled) return;
          const open = data.tickets.find((t) => t.status === "OPEN" || t.status === "PENDING");
          if (!open) {
            setTicket(null);
            setLoading(false);
            return;
          }
          const res = await fetch(`/api/support/tickets/${open.id}/messages`);
          const detail = (await res.json()) as { ticket: Ticket };
          if (!cancelled) setTicket(detail.ticket);
        })
        .catch(() => {})
        .finally(() => !cancelled && setLoading(false));
    } else {
      const guest = loadGuestIdentity();
      if (guest) {
        setGuestIdentity(guest);
        fetch(
          `/api/support/tickets/${guest.ticketId}/messages?email=${encodeURIComponent(guest.email)}&token=${encodeURIComponent(guest.token)}`
        )
          .then((r) => r.json())
          .then((data: { ticket?: Ticket; error?: string }) => {
            if (cancelled) return;
            if (data.ticket) setTicket(data.ticket);
            else saveGuestIdentity(null);
          })
          .catch(() => {})
          .finally(() => !cancelled && setLoading(false));
      } else {
        setLoading(false);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [authed]);

  // SSE — subscribe to ticket channel for live admin replies.
  useEffect(() => {
    if (!ticket) return;
    const url = authed
      ? `/api/support/tickets/${ticket.id}/stream`
      : `/api/support/tickets/${ticket.id}/stream?email=${encodeURIComponent(guestIdentity?.email ?? "")}&token=${encodeURIComponent(guestIdentity?.token ?? "")}`;
    const es = new EventSource(url);
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as
          | { type: "message"; message: Message }
          | { type: "status"; ticket: { status: Ticket["status"] } };
        if (data.type === "message") {
          // Soft chime + accent the unread badge when an admin reply lands.
          // Customer's own outgoing messages echo back through the same
          // stream — skip those to avoid pinging on every send.
          if (data.message.role === "ADMIN") {
            void import("@/lib/notification-sound").then((m) =>
              m.playNotificationSound()
            );
          }
          setTicket((t) => {
            if (!t) return t;
            return t.messages.some((m) => m.id === data.message.id)
              ? t
              : { ...t, messages: [...t.messages, data.message] };
          });
        }
        if (data.type === "status") {
          setTicket((t) => (t ? { ...t, status: data.ticket.status } : t));
        }
      } catch {
        // ignore malformed events
      }
    };
    return () => es.close();
  }, [ticket?.id, authed, guestIdentity?.email]);

  if (loading) {
    return <SupportThreadSkeleton />;
  }

  if (!ticket) {
    return (
      <NewTicketForm
        authed={authed}
        onCreated={(t, identity) => {
          setTicket(t);
          if (identity) {
            saveGuestIdentity(identity);
            setGuestIdentity(identity);
          }
        }}
        onError={setError}
      />
    );
  }

  return (
    <ActiveThread
      ticket={ticket}
      authed={authed}
      guestEmail={guestIdentity?.email}
      guestToken={guestIdentity?.token}
      onMessageSent={(m) =>
        setTicket((t) => {
          if (!t) return t;
          return t.messages.some((x) => x.id === m.id)
            ? t
            : { ...t, messages: [...t.messages, m] };
        })
      }
      onError={setError}
      error={error}
    />
  );
}

function NewTicketForm({
  authed,
  onCreated,
  onError,
}: {
  authed: boolean;
  onCreated: (t: Ticket, identity: GuestIdentity) => void;
  onError: (err: string | null) => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // Customer-chosen priority on creation. Default NORMAL — admin still has
  // override authority but typical Wildberries / Ozon flow lets the requester
  // signal urgency upfront ("заказ потерялся" vs "общий вопрос").
  // Same set of priority options as the admin side — keeping them in sync
  // avoids the "wait, why do I see LOW only in admin?" confusion. LOW is
  // useful when the customer marks an obvious "общий вопрос" so it doesn't
  // crowd HIGH/URGENT in the queue.
  const [priority, setPriority] = useState<
    "LOW" | "NORMAL" | "HIGH" | "URGENT"
  >("NORMAL");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    onError(null);
    try {
      const res = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject || "Вопрос в поддержку",
          body,
          priority,
          guestEmail: authed ? undefined : email,
          guestName: authed ? undefined : name,
        }),
      });
      const data = (await res.json()) as {
        ticket?: Ticket;
        guestToken?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Не удалось создать обращение");
      if (data.ticket) {
        onCreated(
          data.ticket,
          authed
            ? null
            : { ticketId: data.ticket.id, email, token: data.guestToken ?? "" }
        );
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Ошибка сети");
    } finally {
      setSubmitting(false);
    }
  }

  // Mobile compresses inputs and copy a notch — `text-[12px]` placeholders +
  // `h-9` controls keep the new-ticket form tight inside the popup. Desktop
  // restores normal sizes via sm: prefixes.
  const inputCls = "h-9 !text-[12px] sm:!text-sm placeholder:text-[12px] sm:placeholder:text-sm";
  const labelCls = "text-[10px] font-medium uppercase tracking-wider text-muted-foreground";
  return (
    <form onSubmit={submit} className="flex flex-1 min-h-0 flex-col gap-2.5 overflow-y-auto p-3 md:p-4">
      <p className="text-[11px] leading-snug text-muted-foreground md:text-xs">
        Менеджер ответит в этом окне и продублирует ответ на email.
      </p>
      {!authed && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
          <div className="space-y-1">
            <label className={labelCls}>Имя</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} placeholder="Иван" className={inputCls} />
          </div>
          <div className="space-y-1">
            <label className={labelCls}>Email</label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} required type="email" maxLength={200} placeholder="ivan@example.com" className={inputCls} />
          </div>
        </div>
      )}
      <div className="space-y-1">
        <label className={labelCls}>Тема (необязательно)</label>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} placeholder="Например: вопрос по доставке" className={inputCls} />
      </div>
      <div className="space-y-1">
        <label className={labelCls}>Срочность</label>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {(
            [
              { value: "LOW", label: "Низкий" },
              { value: "NORMAL", label: "Обычный" },
              { value: "HIGH", label: "Высокий" },
              { value: "URGENT", label: "Срочно" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPriority(opt.value)}
              className={
                "rounded-full px-2.5 py-1.5 text-[11px] transition " +
                (priority === opt.value
                  ? opt.value === "URGENT"
                    ? "bg-destructive text-white"
                    : opt.value === "HIGH"
                      ? "bg-warning text-foreground"
                      : opt.value === "LOW"
                        ? "bg-muted text-foreground"
                        : "bg-foreground text-background"
                  : "bg-secondary text-muted-foreground hover:bg-secondary/80")
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-1 min-h-0 flex-col space-y-1">
        <label className={labelCls}>Сообщение</label>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          minLength={2}
          maxLength={4000}
          rows={3}
          placeholder="Опишите вопрос подробно — менеджер сразу подскажет"
          className="min-h-[5rem] flex-1 resize-none rounded-md border border-border bg-background p-2.5 text-[12px] placeholder:text-[12px] md:p-3 md:text-sm md:placeholder:text-sm"
        />
      </div>
      <Button type="submit" disabled={submitting || !body.trim()} className="h-10 shrink-0 rounded-full text-[13px] md:text-sm">
        {submitting ? "Отправляем…" : "Написать в поддержку"}
      </Button>
    </form>
  );
}

function ActiveThread({
  ticket,
  authed,
  guestEmail,
  guestToken,
  onMessageSent,
  onError,
  error,
}: {
  ticket: Ticket;
  authed: boolean;
  guestEmail?: string;
  guestToken?: string;
  onMessageSent: (m: Message) => void;
  onError: (err: string | null) => void;
  error: string | null;
}) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [ticket.messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || sending) return;
    setSending(true);
    onError(null);
    try {
      const res = await fetch(`/api/support/tickets/${ticket.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body,
          guestEmail: authed ? undefined : guestEmail,
          guestToken: authed ? undefined : guestToken,
        }),
      });
      const data = (await res.json()) as { message?: Message; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Не удалось отправить");
      if (data.message) onMessageSent(data.message);
      setBody("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Ошибка сети");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="border-b border-border px-3 py-2 text-[10px] leading-snug text-muted-foreground md:px-4 md:text-xs">
        Тикет <span className="font-mono">{ticket.number}</span> · {ticket.subject}
      </div>
      <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto bg-secondary/30 p-3 md:space-y-3 md:p-4">
        {ticket.messages.map((m) => (
          <Bubble key={m.id} message={m} />
        ))}
        {ticket.status === "RESOLVED" && (
          <p className="rounded-xl bg-success/10 p-2.5 text-center text-[11px] leading-snug text-success-foreground md:p-3 md:text-xs">
            Менеджер пометил обращение как решённое. Ответьте, если что-то осталось — мы продолжим.
          </p>
        )}
        {ticket.status === "CLOSED" && (
          <p className="rounded-xl bg-muted/40 p-2.5 text-center text-[11px] leading-snug text-muted-foreground md:p-3 md:text-xs">
            Обращение закрыто. Чтобы продолжить, создайте новое.
          </p>
        )}
      </div>
      {error && (
        <p className="border-t border-destructive/30 bg-destructive/10 px-3 py-2 text-[11px] text-destructive md:px-4 md:text-xs">
          {error}
        </p>
      )}
      <form
        onSubmit={send}
        className="flex items-end gap-2 border-t border-border bg-card p-2.5 md:p-3"
      >
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={1}
          maxLength={4000}
          disabled={ticket.status === "CLOSED"}
          placeholder={ticket.status === "CLOSED" ? "Тикет закрыт" : "Сообщение…"}
          className="max-h-32 flex-1 resize-none rounded-2xl border border-border bg-background p-2 text-[12px] placeholder:text-[12px] md:p-2.5 md:text-sm md:placeholder:text-sm"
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
        <Button
          type="submit"
          disabled={!body.trim() || sending || ticket.status === "CLOSED"}
          aria-label="Отправить"
          className="h-10 w-10 shrink-0 rounded-full p-0"
        >
          <Send className="size-4" />
        </Button>
      </form>
    </div>
  );
}

// Mirrors the active-thread layout while messages are still loading: a few
// alternating bubble placeholders + the input row at the bottom.
function SupportThreadSkeleton() {
  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="border-b border-border px-3 py-2 md:px-4">
        <span className="block h-3 w-1/2 animate-pulse rounded-full bg-foreground/10" />
      </div>
      <div className="flex-1 space-y-2.5 overflow-y-auto bg-secondary/30 p-3 md:space-y-3 md:p-4">
        {[
          { side: "left", w: "70%" },
          { side: "right", w: "55%" },
          { side: "left", w: "60%" },
          { side: "right", w: "40%" },
        ].map((b, i) => (
          <div
            key={i}
            className={cn("flex", b.side === "right" ? "justify-end" : "justify-start")}
          >
            <span
              aria-hidden="true"
              className="block h-10 animate-pulse rounded-2xl bg-foreground/10"
              style={{ width: b.w }}
            />
          </div>
        ))}
      </div>
      <div className="border-t border-border bg-card p-2.5 md:p-3">
        <span className="block h-10 w-full animate-pulse rounded-2xl bg-foreground/10" />
      </div>
    </div>
  );
}

function Bubble({ message }: { message: Message }) {
  const isCustomer = message.role === "CUSTOMER";
  const isSystem = message.role === "SYSTEM";
  if (isSystem) {
    return (
      <p className="text-center text-[11px] text-muted-foreground md:text-xs">{message.body}</p>
    );
  }
  return (
    <div className={cn("flex", isCustomer ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3 py-1.5 text-[12px] leading-snug shadow-sm md:px-3.5 md:py-2 md:text-sm",
          isCustomer ? "bg-foreground text-background" : "bg-card text-foreground"
        )}
      >
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <p className="mt-0.5 text-[9px] opacity-60 md:text-[10px]">
          {new Date(message.createdAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
    </div>
  );
}
