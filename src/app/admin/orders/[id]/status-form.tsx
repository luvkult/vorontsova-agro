"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Truck, Package2, ExternalLink, StickyNote } from "lucide-react";
import { ORDER_STATUS_LABEL } from "@/lib/enum-labels";
import type { OrderStatus } from "@/generated/prisma/enums";
import {
  changeOrderStatus,
  createCdekOrderAction,
  cancelOrderAction,
  markOrderPaidAction,
  updateTrackingAction,
  addInternalNoteAction,
  type ChangeStatusState,
  type CreateCdekState,
  type CancelState,
  type MarkPaidState,
  type TrackingState,
  type InternalNoteState,
} from "./actions";

const STATUSES: ReadonlyArray<OrderStatus> = [
  "PENDING",
  "PAID",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
];

const CANCEL_REASONS = [
  { value: "OUT_OF_STOCK", label: "Нет на складе" },
  { value: "CUSTOMER_REQUEST", label: "По просьбе клиента" },
  { value: "WRONG_ADDRESS", label: "Неверный адрес" },
  { value: "PAYMENT_TIMEOUT", label: "Не оплачено в срок" },
  { value: "FRAUD", label: "Подозрение в мошенничестве" },
  { value: "OTHER", label: "Прочее" },
] as const;

type Props = {
  orderId: string;
  orderNumber: string;
  currentStatus: OrderStatus;
  deliveryMethod: string;
  paymentStatus: string;
  paymentMethod: string;
  cdekUuid: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
};

export function StatusForm({
  orderId,
  orderNumber,
  currentStatus,
  deliveryMethod,
  paymentStatus,
  paymentMethod,
  cdekUuid,
  trackingNumber,
  trackingUrl,
}: Props) {
  return (
    <div className="space-y-4">
      <StatusBlock orderId={orderId} currentStatus={currentStatus} />
      <PaymentBlock
        orderId={orderId}
        paymentStatus={paymentStatus}
        paymentMethod={paymentMethod}
        currentStatus={currentStatus}
      />
      <TrackingBlock
        orderId={orderId}
        trackingNumber={trackingNumber}
        trackingUrl={trackingUrl}
      />
      {deliveryMethod === "CDEK" && (
        <CdekBlock orderId={orderId} orderNumber={orderNumber} cdekUuid={cdekUuid} />
      )}
      <NoteBlock orderId={orderId} />
      <DangerZone orderId={orderId} currentStatus={currentStatus} />
    </div>
  );
}

const initialMarkPaid: MarkPaidState = {};

function PaymentBlock({
  orderId,
  paymentStatus,
  paymentMethod,
  currentStatus,
}: {
  orderId: string;
  paymentStatus: string;
  paymentMethod: string;
  currentStatus: OrderStatus;
}) {
  const [state, action, pending] = useActionState(
    markOrderPaidAction,
    initialMarkPaid
  );
  useEffect(() => {
    if (state.ok) toast.success("Оплата подтверждена вручную");
    else if (state.error) toast.error(state.error);
  }, [state]);

  if (paymentStatus === "paid") return null;
  if (currentStatus === "CANCELLED" || currentStatus === "REFUNDED") return null;

  return (
    <form
      action={action}
      className="rounded-2xl border border-warning/30 bg-warning/5 p-5"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <h3 className="font-heading text-base font-semibold">Оплата</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {paymentMethod === "CASH"
          ? "При получении (наличными). Подтвердите после получения денег от клиента."
          : paymentMethod === "TRANSFER"
            ? "Безнал. Подтвердите вручную после получения средств на расчётный счёт."
            : "Webhook ЮKassa не пришёл, либо клиент платит другим способом. Подтвердите оплату вручную, если получили деньги."}
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[14rem] space-y-1.5">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">
            Заметка (опционально)
          </label>
          <Input
            name="note"
            maxLength={300}
            placeholder="Перевод от 04.05, плательщик Иванов И."
            className="h-10"
          />
        </div>
        <Button
          type="submit"
          disabled={pending}
          className="h-10 gap-2 rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          {pending ? "Подтверждаем…" : "Подтвердить оплату"}
        </Button>
      </div>
    </form>
  );
}

const initialChange: ChangeStatusState = {};

function StatusBlock({
  orderId,
  currentStatus,
}: {
  orderId: string;
  currentStatus: OrderStatus;
}) {
  const [state, action, pending] = useActionState(changeOrderStatus, initialChange);

  useEffect(() => {
    if (state.ok) toast.success("Статус заказа обновлён");
    else if (state.error) toast.error("Не удалось изменить статус", { description: state.error });
  }, [state]);

  return (
    <form action={action} className="rounded-2xl border border-border bg-card p-5">
      <h3 className="font-heading text-base font-semibold">Статус заказа</h3>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="orderId" value={orderId} />
        <div className="flex-1 space-y-1.5">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Новый статус</label>
          <Select name="status" defaultValue={currentStatus}>
            <SelectTrigger className="h-10 w-full rounded-full">
              <SelectValue>
                {(v) => ORDER_STATUS_LABEL[v as OrderStatus] ?? String(v)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{ORDER_STATUS_LABEL[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 min-w-[14rem] space-y-1.5">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Комментарий</label>
          <Input name="comment" maxLength={500} placeholder="Передан в доставку…" className="h-10" />
        </div>
        <Button type="submit" disabled={pending} className="h-10 rounded-full bg-foreground text-background hover:bg-foreground/85">
          {pending ? "Сохраняем…" : "Применить"}
        </Button>
      </div>
    </form>
  );
}

const initialTracking: TrackingState = {};

function TrackingBlock({
  orderId,
  trackingNumber,
  trackingUrl,
}: {
  orderId: string;
  trackingNumber: string | null;
  trackingUrl: string | null;
}) {
  const [state, action, pending] = useActionState(updateTrackingAction, initialTracking);

  useEffect(() => {
    if (state.ok) toast.success("Трек-номер сохранён");
    else if (state.error) toast.error("Не удалось сохранить", { description: state.error });
  }, [state]);

  return (
    <form action={action} className="rounded-2xl border border-border bg-card p-5">
      <h3 className="flex items-center gap-2 font-heading text-base font-semibold">
        <Truck className="size-4" />
        Трек-номер
      </h3>
      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <input type="hidden" name="orderId" value={orderId} />
        <div className="space-y-1.5">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Номер</label>
          <Input
            name="trackingNumber"
            defaultValue={trackingNumber ?? ""}
            placeholder="1234567890"
            maxLength={80}
            className="h-10 font-mono text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">URL отслеживания</label>
          <Input
            name="trackingUrl"
            defaultValue={trackingUrl ?? ""}
            placeholder="https://www.cdek.ru/ru/tracking?order_id=…"
            maxLength={300}
            className="h-10 text-sm"
          />
        </div>
        <div className="flex items-end">
          <Button type="submit" disabled={pending} className="h-10 rounded-full">
            {pending ? "Сохраняем…" : "Сохранить"}
          </Button>
        </div>
      </div>
      {trackingUrl && (
        <a
          href={trackingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1 text-xs text-brand hover:underline"
        >
          Открыть страницу отслеживания
          <ExternalLink className="size-3" />
        </a>
      )}
    </form>
  );
}

const initialCdek: CreateCdekState = {};

function CdekBlock({
  orderId,
  orderNumber,
  cdekUuid,
}: {
  orderId: string;
  orderNumber: string;
  cdekUuid: string | null;
}) {
  const [state, action, pending] = useActionState(createCdekOrderAction, initialCdek);

  useEffect(() => {
    if (state.ok) toast.success(`Заказ ${orderNumber} создан в СДЭК`, { description: state.uuid });
    else if (state.error) toast.error("Не удалось создать", { description: state.error });
  }, [state, orderNumber]);

  if (cdekUuid) {
    return (
      <div className="rounded-2xl border border-success/30 bg-success/5 p-5">
        <h3 className="flex items-center gap-2 font-heading text-base font-semibold text-success-foreground">
          <Package2 className="size-4" />
          Заказ передан в СДЭК
        </h3>
        <p className="mt-2 text-xs text-muted-foreground">UUID: <span className="font-mono">{cdekUuid}</span></p>
        <p className="mt-1 text-xs text-muted-foreground">Статусы синхронизируются автоматически через webhook.</p>
      </div>
    );
  }

  return (
    <form action={action} className="rounded-2xl border border-border bg-card p-5">
      <input type="hidden" name="orderId" value={orderId} />
      <h3 className="flex items-center gap-2 font-heading text-base font-semibold">
        <Package2 className="size-4" />
        Создать заказ в СДЭК
      </h3>
      <p className="mt-2 text-xs text-muted-foreground">
        Передаёт заказ в личный кабинет СДЭК (test-окружение). Получаем UUID, трек-страницу и автоматические статусы.
      </p>
      <Button type="submit" disabled={pending} className="mt-4 h-10 rounded-full">
        {pending ? "Создаём…" : "Передать в СДЭК"}
      </Button>
    </form>
  );
}

const initialNote: InternalNoteState = {};

function NoteBlock({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(addInternalNoteAction, initialNote);
  const [value, setValue] = useState("");

  useEffect(() => {
    if (state.ok) {
      toast.success("Заметка добавлена");
      setValue("");
    } else if (state.error) {
      toast.error("Не удалось", { description: state.error });
    }
  }, [state]);

  return (
    <form action={action} className="rounded-2xl border border-border bg-card p-5">
      <input type="hidden" name="orderId" value={orderId} />
      <h3 className="flex items-center gap-2 font-heading text-base font-semibold">
        <StickyNote className="size-4" />
        Внутренняя заметка
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Видна только администратору и сотрудникам. Не попадает в письма клиенту.
      </p>
      <textarea
        name="note"
        rows={3}
        maxLength={2000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Звонил клиент, перенёс отгрузку на пятницу…"
        className="mt-3 w-full resize-y rounded-md border border-border bg-background p-3 text-sm"
      />
      <Button type="submit" disabled={pending || !value.trim()} className="mt-3 h-10 rounded-full">
        {pending ? "Сохраняем…" : "Добавить заметку"}
      </Button>
    </form>
  );
}

const initialCancel: CancelState = {};

function DangerZone({
  orderId,
  currentStatus,
}: {
  orderId: string;
  currentStatus: OrderStatus;
}) {
  const [state, action, pending] = useActionState(cancelOrderAction, initialCancel);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("CUSTOMER_REQUEST");
  const [comment, setComment] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (state.ok) {
      toast.success("Заказ отменён");
      setOpen(false);
      setConfirmOpen(false);
    } else if (state.error) {
      toast.error("Не удалось", { description: state.error });
    }
  }, [state]);

  if (currentStatus === "CANCELLED" || currentStatus === "REFUNDED") return null;

  return (
    <>
      <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
        <h3 className="font-heading text-base font-semibold text-destructive">Опасная зона</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Отмена возвращает остатки на склад и уведомляет клиента.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => setOpen(true)}
          className="mt-3 h-10 rounded-full border-destructive/40 text-destructive hover:bg-destructive/10"
        >
          Отменить заказ
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Отмена заказа</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-muted-foreground">Причина</label>
              <Select value={reason} onValueChange={(v) => v && setReason(v)}>
                <SelectTrigger className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CANCEL_REASONS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-muted-foreground">Комментарий</label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Например: Клиент попросил отменить, оформит в другом размере"
                className="w-full rounded-md border border-border bg-background p-3 text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-full">
              Закрыть
            </Button>
            <Button
              variant="outline"
              onClick={() => setConfirmOpen(true)}
              className="rounded-full border-destructive/40 text-destructive hover:bg-destructive/10"
            >
              Отменить заказ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Точно отменить?</AlertDialogTitle>
            <AlertDialogDescription>
              Это действие нельзя откатить — клиент получит уведомление.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Передумал</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                const fd = new FormData();
                fd.append("orderId", orderId);
                fd.append("reason", reason);
                if (comment) fd.append("comment", comment);
                action(fd);
              }}
            >
              {pending ? "Отменяем…" : "Да, отменить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
