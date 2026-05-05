import { create } from "zustand";

type Mode = "sign-in" | "sign-up";

type AuthModalState = {
  mode: Mode | null;
  // Carried across the sign-in flow: when set, the sign-in form will
  // navigate here instead of `router.refresh()` after success. Used for
  // guest-checkout: clicking "Оформить заказ" opens the modal with
  // `nextUrl="/checkout"`, so login lands the user on checkout directly.
  nextUrl: string | null;
  open: (mode: Mode, nextUrl?: string | null) => void;
  close: () => void;
  setMode: (mode: Mode) => void;
};

export const useAuthModal = create<AuthModalState>((set) => ({
  mode: null,
  nextUrl: null,
  open: (mode, nextUrl = null) => set({ mode, nextUrl }),
  close: () => set({ mode: null, nextUrl: null }),
  setMode: (mode) => set({ mode }),
}));
