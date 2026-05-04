"use client";

import { create } from "zustand";

// Tracks which bottom-anchored promo banners are currently visible. The chat
// FAB reads this to lift itself above stacked banners — when a banner is
// dismissed, FAB animates back down to its baseline position.
type State = {
  cookieVisible: boolean;
  cityVisible: boolean;
  setCookieVisible: (v: boolean) => void;
  setCityVisible: (v: boolean) => void;
};

export const useBottomStack = create<State>((set) => ({
  cookieVisible: false,
  cityVisible: false,
  setCookieVisible: (v) => set({ cookieVisible: v }),
  setCityVisible: (v) => set({ cityVisible: v }),
}));
