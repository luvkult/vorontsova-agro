import { create } from "zustand";

type Mode = "sign-in" | "sign-up";

type AuthModalState = {
  mode: Mode | null;
  open: (mode: Mode) => void;
  close: () => void;
  setMode: (mode: Mode) => void;
};

export const useAuthModal = create<AuthModalState>((set) => ({
  mode: null,
  open: (mode) => set({ mode }),
  close: () => set({ mode: null }),
  setMode: (mode) => set({ mode }),
}));
