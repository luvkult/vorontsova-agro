"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { ShieldCheck, ShieldAlert, KeyRound, Copy, Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  confirmTotpAction,
  disableTotpAction,
  regenerateRecoveryCodesAction,
  startTotpSetupAction,
  type TotpState,
} from "./actions";

const initial: TotpState = {};

type Props = {
  enabled: boolean;
  qrDataUrl?: string | null;
  secret?: string | null;
  accountEmail: string;
};

export function TotpSetup({ enabled, qrDataUrl, secret, accountEmail }: Props) {
  const [state, action, pending] = useActionState(confirmTotpAction, initial);
  const [setupQr, setSetupQr] = useState<string | null>(qrDataUrl ?? null);
  const [setupSecret, setSetupSecret] = useState<string | null>(secret ?? null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("Двухфакторная аутентификация включена");
      if (state.recoveryCodes) setRecoveryCodes(state.recoveryCodes);
    }
  }, [state.ok, state.recoveryCodes]);

  if (enabled) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-success/30 bg-success/5 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" />
            <div className="flex-1">
              <p className="font-semibold">Двухфакторная аутентификация активна</p>
              <p className="mt-1 text-sm text-muted-foreground">
                При входе в аккаунт нужно вводить 6-значный код из приложения-аутентификатора
                (Google Authenticator, Authy, 1Password).
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <PasswordReauthDialog
              mode="disable"
              triggerLabel="Отключить 2FA"
              onSuccess={(qr, secret) => {
                if (qr) {
                  setSetupQr(qr);
                  setSetupSecret(secret);
                }
              }}
            />
            <PasswordReauthDialog
              mode="regenerate"
              triggerLabel="Сгенерировать резервные коды"
              onSuccess={(_qr, _secret, codes) => {
                if (codes) setRecoveryCodes(codes);
              }}
            />
          </div>
        </div>
        {recoveryCodes && (
          <RecoveryCodesPanel
            codes={recoveryCodes}
            onClose={() => setRecoveryCodes(null)}
          />
        )}
      </div>
    );
  }

  if (!setupQr) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <div className="flex-1">
            <p className="font-semibold">Двухфакторная аутентификация выключена</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Дополнительный 6-значный код при входе. Защищает аккаунт даже если
              пароль украдут.
            </p>
          </div>
        </div>
        <div className="mt-4">
          <PasswordReauthDialog
            mode="enable"
            triggerLabel="Включить 2FA"
            accountEmail={accountEmail}
            onSuccess={(qr, secret) => {
              if (qr) {
                setSetupQr(qr);
                setSetupSecret(secret);
              }
            }}
          />
        </div>
      </div>
    );
  }

  if (recoveryCodes) {
    return <RecoveryCodesPanel codes={recoveryCodes} onClose={() => setRecoveryCodes(null)} />;
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="font-semibold">Шаг 1 — отсканируйте QR-код</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Откройте Google Authenticator, Authy или 1Password и наведите камеру.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        <Image
          src={setupQr}
          alt="QR-код для 2FA"
          width={200}
          height={200}
          className="rounded-xl border border-border"
          unoptimized
        />
        <div className="text-sm">
          <p className="text-muted-foreground">Если QR-код не считывается, введите ключ вручную:</p>
          <p className="mt-1 break-all rounded-md bg-secondary/60 px-3 py-2 font-mono text-xs">
            {setupSecret}
          </p>
        </div>
      </div>

      <form action={action} className="mt-6 space-y-3">
        <p className="font-semibold">Шаг 2 — подтвердите кодом</p>
        <div className="space-y-1.5">
          <Label htmlFor="token">Код из приложения</Label>
          <Input
            id="token"
            name="token"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            placeholder="000000"
            autoComplete="one-time-code"
            required
            className="max-w-[200px] font-mono text-lg tracking-widest"
          />
          {state.error && (
            <p className="text-xs text-destructive">{state.error}</p>
          )}
        </div>
        <Button
          type="submit"
          disabled={pending}
          className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          {pending ? "Проверяем…" : "Подтвердить и включить"}
        </Button>
      </form>
    </div>
  );
}

function PasswordReauthDialog({
  mode,
  triggerLabel,
  accountEmail,
  onSuccess,
}: {
  mode: "enable" | "disable" | "regenerate";
  triggerLabel: string;
  accountEmail?: string;
  onSuccess: (
    qr: string | null,
    secret: string | null,
    recoveryCodes?: string[]
  ) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      if (mode === "enable") {
        const r = await startTotpSetupAction(formData);
        if (!r.ok) {
          setError(r.fieldErrors?.currentPassword ?? r.error ?? "Не удалось");
          return;
        }
        const { buildQrDataUrl } = await import("@/lib/totp");
        const qr = await buildQrDataUrl(r.secret!, accountEmail ?? "");
        onSuccess(qr, r.secret!);
        setOpen(false);
      } else if (mode === "regenerate") {
        const r = await regenerateRecoveryCodesAction({}, formData);
        if (!r.ok) {
          setError(r.fieldErrors?.currentPassword ?? r.error ?? "Не удалось");
          return;
        }
        toast.success("Новые резервные коды сгенерированы", {
          description: "Сохраните их — старые коды больше не работают.",
        });
        onSuccess(null, null, r.recoveryCodes);
        setOpen(false);
      } else {
        const r = await disableTotpAction({}, formData);
        if (r.error) {
          setError(r.fieldErrors?.currentPassword ?? r.error);
          return;
        }
        toast.success("2FA отключена");
        onSuccess(null, null);
        setOpen(false);
      }
    });
  }

  const isDisable = mode === "disable";
  const isRegen = mode === "regenerate";

  return (
    <>
      <Button
        type="button"
        variant={isDisable || isRegen ? "outline" : undefined}
        onClick={() => setOpen(true)}
        className={
          isDisable || isRegen
            ? "rounded-full"
            : "rounded-full bg-foreground text-background hover:bg-foreground/85"
        }
      >
        {!isDisable && !isRegen && <KeyRound className="size-4" />}
        {isRegen && <RefreshCw className="size-4" />}
        {triggerLabel}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {isDisable
              ? "Отключить 2FA"
              : isRegen
                ? "Сгенерировать новые коды"
                : "Подтвердите паролем"}
          </DialogTitle>
          <DialogDescription>
            {isDisable
              ? "Аккаунт станет менее защищённым. Подтвердите текущим паролем."
              : isRegen
                ? "Все ранее выпущенные резервные коды перестанут работать. Введите пароль для подтверждения."
                : "Двухфакторная аутентификация — критический параметр безопасности. Введите текущий пароль, чтобы продолжить."}
          </DialogDescription>
        </DialogHeader>
        <form action={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="currentPassword">Текущий пароль</Label>
            <Input
              id="currentPassword"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              className="rounded-full"
            >
              Отмена
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className={
                isDisable
                  ? "rounded-full bg-destructive text-white hover:bg-destructive/90"
                  : "rounded-full bg-foreground text-background hover:bg-foreground/85"
              }
            >
              {pending
                ? "Проверяем…"
                : isDisable
                  ? "Отключить"
                  : isRegen
                    ? "Сгенерировать"
                    : "Продолжить"}
            </Button>
          </DialogFooter>
        </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Renders the freshly-generated recovery codes for the user to save. Shown
// once — the codes are stored hashed and cannot be retrieved later.
function RecoveryCodesPanel({
  codes,
  onClose,
}: {
  codes: string[];
  onClose: () => void;
}) {
  const text = codes.join("\n");
  function copyAll() {
    navigator.clipboard.writeText(text).then(
      () => toast.success("Коды скопированы"),
      () => toast.error("Не удалось скопировать")
    );
  }
  function downloadTxt() {
    const blob = new Blob(
      [
        `Резервные коды Воронцова Агро\n` +
          `Сохранено: ${new Date().toLocaleString("ru-RU")}\n\n` +
          text +
          `\n\nКаждый код одноразовый. Используйте при потере доступа к приложению-аутентификатору.\n`,
      ],
      { type: "text/plain;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vorontsova-agro-2fa-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="rounded-2xl border border-ochre/40 bg-ochre/5 p-5">
      <div className="flex items-start gap-3">
        <KeyRound className="mt-0.5 size-5 shrink-0 text-ochre" />
        <div className="flex-1">
          <p className="font-semibold">Сохраните резервные коды</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Это единственный момент, когда мы показываем коды. Каждый код
            работает один раз — используйте при потере доступа к приложению.
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-background p-4 font-mono text-sm">
        {codes.map((c) => (
          <div key={c} className="rounded-md bg-secondary/50 px-3 py-2 text-center tracking-wider">
            {c}
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={copyAll}
          className="rounded-full"
        >
          <Copy className="size-4" />
          Копировать все
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={downloadTxt}
          className="rounded-full"
        >
          <Download className="size-4" />
          Скачать .txt
        </Button>
        <Button
          type="button"
          onClick={onClose}
          className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          Я сохранил коды
        </Button>
      </div>
    </div>
  );
}
