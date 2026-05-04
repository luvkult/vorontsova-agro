"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  isNotificationsMuted,
  playNotificationSound,
  setNotificationsMuted,
} from "@/lib/notification-sound";

// Toggle for the in-app chime that fires on real-time events (admin reply
// in support, new order on /admin, etc.). Persists in localStorage so the
// preference sticks across sessions and devices that share storage.
export function SoundMuteToggle() {
  const [muted, setMuted] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setMuted(isNotificationsMuted());
    setHydrated(true);
  }, []);

  function toggle() {
    const next = !muted;
    setNotificationsMuted(next);
    setMuted(next);
    // Preview the chime when un-muting so the user hears what they enabled.
    if (!next) playNotificationSound();
  }

  if (!hydrated) return null;
  return (
    <button
      type="button"
      onClick={toggle}
      role="switch"
      aria-checked={!muted}
      className="flex w-full items-start gap-3 rounded-2xl border border-border bg-card p-4 text-left transition hover:border-foreground/40"
    >
      <div
        className={
          "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full " +
          (muted
            ? "bg-muted text-muted-foreground"
            : "bg-foreground text-background")
        }
      >
        {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Звук уведомлений</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {muted
            ? "Отключён — события приходят только тостом."
            : "Мягкий «динь» при ответе в поддержку и других real-time событиях."}
        </p>
      </div>
      <span
        className={
          "ml-auto inline-flex h-6 w-10 shrink-0 items-center rounded-full border " +
          (muted
            ? "border-border bg-muted"
            : "border-foreground/15 bg-foreground")
        }
      >
        <span
          className={
            "block size-4 rounded-full bg-background shadow transition-all " +
            (muted ? "ml-1" : "ml-5")
          }
        />
      </span>
    </button>
  );
}
