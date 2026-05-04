import { create } from "zustand";

// Server-hydrated set of product IDs the current user has favorited. Lets
// any product card across the site reflect the active heart state without
// fetching wishlist on each page. Mutations here are optimistic — server
// action persists in the background via toggleWishlistAction.
type WishlistState = {
  ids: Set<string>;
  hydrate: (ids: string[]) => void;
  toggle: (productId: string, next: boolean) => void;
  clear: () => void;
  has: (productId: string) => boolean;
};

export const useWishlist = create<WishlistState>((set, get) => ({
  ids: new Set(),
  hydrate: (ids) => set({ ids: new Set(ids) }),
  toggle: (productId, next) =>
    set((s) => {
      const ids = new Set(s.ids);
      if (next) ids.add(productId);
      else ids.delete(productId);
      return { ids };
    }),
  clear: () => set({ ids: new Set() }),
  has: (productId) => get().ids.has(productId),
}));
