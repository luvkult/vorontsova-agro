"use client";

import { create } from "zustand";

type SupportState = {
  isOpen: boolean;
  unread: number;
  open: () => void;
  close: () => void;
  toggle: () => void;
  setUnread: (n: number) => void;
};

export const useSupport = create<SupportState>((set) => ({
  isOpen: false,
  unread: 0,
  open: () => set({ isOpen: true, unread: 0 }),
  close: () => set({ isOpen: false }),
  toggle: () => set((s) => ({ isOpen: !s.isOpen, unread: s.isOpen ? s.unread : 0 })),
  setUnread: (n) => set({ unread: n }),
}));
