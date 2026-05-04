"use client";

import { useEffect } from "react";
import { useWishlist } from "@/lib/wishlist-store";

// Server passes a fresh array reference on every render even when contents
// are identical. A sorted+joined fingerprint guards the effect so unrelated
// re-renders don't blow away in-flight optimistic toggles by re-hydrating
// from stale server data.
export function WishlistHydrator({ ids }: { ids: string[] }) {
  const fingerprint = [...ids].sort().join(",");
  useEffect(() => {
    useWishlist.getState().hydrate(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fingerprint]);
  return null;
}
