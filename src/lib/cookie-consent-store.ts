"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

// Levels: "all" (analytics + marketing), "essential" (auth/cart/CSRF only),
// null = no choice yet → show banner. FZ-152 art. 9: consent must be revocable.
export type ConsentLevel = "all" | "essential";

type ConsentState = {
  level: ConsentLevel | null;
  decidedAt: number | null;
  manualOpen: boolean;
  accept: (level: ConsentLevel) => void;
  revoke: () => void;
  openManually: () => void;
  closeManually: () => void;
};

export const useConsent = create<ConsentState>()(
  persist(
    (set) => ({
      level: null,
      decidedAt: null,
      manualOpen: false,

      accept: (level) =>
        set({
          level,
          decidedAt: Date.now(),
          manualOpen: false,
        }),

      revoke: () =>
        set({
          level: null,
          decidedAt: null,
          manualOpen: true,
        }),

      openManually: () => set({ manualOpen: true }),
      closeManually: () => set({ manualOpen: false }),
    }),
    {
      name: "alex:cookie-consent",
      version: 1,
      partialize: (s) => ({ level: s.level, decidedAt: s.decidedAt }),
    }
  )
);

export function selectShouldShow(state: ConsentState): boolean {
  return state.level === null || state.manualOpen;
}
