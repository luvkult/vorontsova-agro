"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  SUPPORT_STATUS_LABEL,
  SUPPORT_PRIORITY_LABEL,
} from "@/lib/enum-labels";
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
  status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  messages: Message[];
};

type CannedResponse = {
  id: string;
  label: string;
  body: string;
  slot: number | null;
};

// Admin can set PENDING / RESOLVED / CLOSED. OPEN is the initial state set by
// the customer when they file the ticket — letting an admin revert to OPEN is
// confusing ("waiting for admin" while admin already opened it). Reopening
// happens automatically when the customer replies on a RESOLVED ticket.
const ADMIN_STATUS_OPTIONS = [
  { value: "PENDING", label: SUPPORT_STATUS_LABEL.PENDING },
  { value: "RESOLVED", label: SUPPORT_STATUS_LABEL.RESOLVED },
  { value: "CLOSED", label: SUPPORT_STATUS_LABEL.CLOSED },
] as const;

const PRIORITY_OPTIONS = [
  { value: "LOW", label: SUPPORT_PRIORITY_LABEL.LOW },
  { value: "NORMAL", label: SUPPORT_PRIORITY_LABEL.NORMAL },
  { value: "HIGH", label: SUPPORT_PRIORITY_LABEL.HIGH },
  { value: "URGENT", label: SUPPORT_PRIORITY_LABEL.URGENT },
] as const;

export function AdminSupportThread({
  ticket: initial,
  cannedResponses,
}: {
  ticket: Ticket;
  cannedResponses: CannedResponse[];
}) {
  const [ticket, setTicket] = useState(initial);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
          | { type: "status"; ticket: { status: Ticket["status"]; priority: Ticket["priority"] } };
        if (data.type === "message") {
          setTicket((t) =>
            t.messages.some((m) => m.id === data.message.id)
              ? t
              : { ...t, messages: [...t.messages, data.message] }
          );
        }
        if (data.type === "status") {
          setTicket((t) => ({ ...t, status: data.ticket.status, priority: data.ticket.priority }));
        }
      } catch {
        /* malformed */
      }
    };
    return () => es.close();
  }, [ticket.id]);

  // Alt+1..9 → insert canned response into the textarea.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!e.altKey || e.metaKey || e.ctrlKey) return;
      const digit = Number(e.key);
      if (!digit || digit < 1 || digit > 9) return;
      const c = cannedResponses.find((r) => r.slot === digit);
      if (!c) return;
      e.preventDefault();
      setBody((prev) => (prev ? `${prev}\n${c.body}` : c.body));
      textareaRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cannedResponses]);

  async function send() {
    if (!body.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/admin/support/tickets/${ticket.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Admin reply implicitly sets the ticket to PENDING (in progress) —
        // the chip-row that let admin pick "RESOLVED on send" was redundant
        // with the status select on the side and confused the flow.
        body: JSON.stringify({ body, status: "PENDING" }),
      });
      const data = (await res.json()) as { message?: Message; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Ошибка отправки");
      if (data.message) {
        const reply = data.message;
        setTicket((t) => ({
          ...t,
          messages: t.messages.some((m) => m.id === reply.id)
            ? t.messages
            : [...t.messages, reply],
          status: "PENDING",
        }));
        setBody("");
      }
    } catch (err) {
      toast.error("Не удалось отправить", {
        description: err instanceof Error ? err.message : "Сетевая ошибка",
      });
    } finally {
      setSending(false);
    }
  }

  async function changeStatus(next: Ticket["status"]) {
    try {
      const res = await fetch(`/api/admin/support/tickets/${ticket.id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error();
      setTicket((t) => ({ ...t, status: next }));
      toast.success("Статус обновлён");
    } catch {
      toast.error("Не удалось обновить статус");
    }
  }

  async function changePriority(next: Ticket["priority"]) {
    try {
      const res = await fetch(`/api/admin/support/tickets/${ticket.id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: ticket.status, priority: next }),
      });
      if (!res.ok) throw new Error();
      setTicket((t) => ({ ...t, priority: next }));
    } catch {
      toast.error("Не удалось обновить приоритет");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
      <div className="flex h-[70vh] min-h-[480px] min-w-0 flex-col rounded-2xl border border-border bg-card">
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-secondary/20 p-4">
          {ticket.messages.map((m) => (
            <Bubble key={m.id} message={m} />
          ))}
        </div>
        <div className="flex items-end gap-2 border-t border-border p-3">
          <textarea
            ref={textareaRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            maxLength={4000}
            placeholder="Ответ клиенту… (Enter — отправить, Shift+Enter — перенос строки, Alt+1..9 — заготовка)"
            className="max-h-40 flex-1 resize-y rounded-xl border border-border bg-background p-2.5 text-sm"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <Button
            type="button"
            onClick={send}
            disabled={!body.trim() || sending}
            className="h-10 w-10 shrink-0 rounded-full p-0"
            aria-label="Отправить"
          >
            <Send className="size-4" />
          </Button>
        </div>
      </div>

      <aside className="space-y-3 min-w-0">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Статус</p>
          <Select
            value={ticket.status === "OPEN" ? "PENDING" : ticket.status}
            onValueChange={(v) => v && changeStatus(v as Ticket["status"])}
          >
            <SelectTrigger className="mt-2 h-10 w-full rounded-full">
              <SelectValue>
                {(v) => SUPPORT_STATUS_LABEL[v as string] ?? String(v)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {ADMIN_STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
            <span className="font-medium text-foreground">Решён</span> — клиент может
            переоткрыть, ответив. <span className="font-medium text-foreground">Закрыт</span>{" "}
            — финал, ответы запрещены.
          </p>

          <p className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">Приоритет</p>
          <Select value={ticket.priority} onValueChange={(v) => v && changePriority(v as Ticket["priority"])}>
            <SelectTrigger className="mt-2 h-10 w-full rounded-full">
              <SelectValue>
                {(v) => SUPPORT_PRIORITY_LABEL[v as string] ?? String(v)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
            Клиент выставил при создании — поднимайте только если действительно срочно.
          </p>
        </div>

        {cannedResponses.length > 0 && (
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
              <Sparkles className="size-3" />
              Заготовки (Alt+1..9)
            </p>
            <div className="mt-3 space-y-1.5">
              {cannedResponses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setBody((prev) => (prev ? `${prev}\n${c.body}` : c.body));
                    textareaRef.current?.focus();
                  }}
                  className="flex w-full items-start gap-2 rounded-lg border border-border bg-background p-2 text-left text-xs transition hover:border-foreground/40 hover:bg-secondary"
                >
                  {c.slot && (
                    <span className="grid size-5 shrink-0 place-items-center rounded bg-secondary font-mono text-[10px] font-semibold">
                      {c.slot}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.label}</p>
                    <p className="line-clamp-2 text-muted-foreground">{c.body}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

function Bubble({ message }: { message: Message }) {
  const isAdmin = message.role === "ADMIN";
  const isSystem = message.role === "SYSTEM";
  if (isSystem) {
    return <p className="text-center text-xs text-muted-foreground">{message.body}</p>;
  }
  return (
    <div className={cn("flex", isAdmin ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-snug shadow-sm",
          isAdmin ? "bg-foreground text-background" : "bg-card text-foreground"
        )}
      >
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <p className="mt-1 text-[10px] opacity-60">
          {new Date(message.createdAt).toLocaleString("ru-RU", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      </div>
    </div>
  );
}
