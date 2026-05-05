import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";

// Dedup the wishlist read per request. Without this, RootLayout's
// hydrator + any product page that re-checks the wishlist heart fire
// independent queries against the same user.
export const getWishlistIds = cache(async (userId: string | undefined) => {
  if (!userId) return [];
  const rows = await db.wishlistItem.findMany({
    where: { userId },
    select: { productId: true },
  });
  return rows.map((r) => r.productId);
});
