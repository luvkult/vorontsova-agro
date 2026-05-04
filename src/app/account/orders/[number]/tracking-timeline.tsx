import { Check, Circle } from "lucide-react";

const STEPS: { key: string; label: string }[] = [
  { key: "PENDING", label: "Создан" },
  { key: "PAID", label: "Оплачен" },
  { key: "PROCESSING", label: "Собирается" },
  { key: "SHIPPED", label: "Отправлен" },
  { key: "DELIVERED", label: "Доставлен" },
];

const ORDER = STEPS.map((s) => s.key);

export function TrackingTimeline({ status }: { status: string }) {
  // Refunded / cancelled orders don't follow the linear flow — render a flat
  // status badge instead of the stepper.
  if (status === "CANCELLED" || status === "REFUNDED") return null;

  const currentIdx = ORDER.indexOf(status);

  return (
    // `gap-2.5` on mobile gives each label its own breathing room — at
    // text-[10px] adjacent words like «Собирается» / «Отправлен» visually
    // collide with the previous tighter `gap-1`. Each cell uses `px-1` so
    // even slightly long labels don't bleed into neighbours.
    <ol className="grid grid-cols-5 gap-2.5 md:gap-3">
      {STEPS.map((s, i) => {
        const reached = i <= currentIdx;
        const active = i === currentIdx;
        return (
          <li
            key={s.key}
            className="flex min-w-0 flex-col items-center px-1 text-center"
          >
            <span
              className={`grid size-8 shrink-0 place-items-center rounded-full transition-colors ${
                reached
                  ? "bg-success text-white"
                  : "bg-secondary text-muted-foreground"
              } ${active ? "ring-2 ring-success/30 ring-offset-2 ring-offset-card" : ""}`}
              aria-current={active ? "step" : undefined}
            >
              {reached ? (
                <Check className="size-4" />
              ) : (
                <Circle className="size-3" />
              )}
            </span>
            <span
              className={`mt-2 block w-full break-words text-[10px] font-medium leading-tight hyphens-auto md:text-xs ${
                reached ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              {s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
