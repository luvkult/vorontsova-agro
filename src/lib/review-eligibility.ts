import "server-only";
import { db } from "@/lib/db";

// "Verified buyer" gate. A user can review a product only if they have at
// least one OrderItem for that productId, in an order whose status is
// `DELIVERED` (got it) or `REFUNDED` (got it then returned — Wildberries /
// Ozon convention: such reviews are valuable signal about quality issues).
//
// All other statuses fail:
//   - PENDING / PAID / PROCESSING / SHIPPED — hasn't received the item yet.
//   - CANCELLED — never received it.
//
// Used as a single source of truth by `submitReviewAction` (server-side
// authorization) and by the PDP renderer (decides whether to mount the form
// or show a hint), so UI and API can never disagree.
export async function canUserReviewProduct(
  userId: string,
  productId: string
): Promise<boolean> {
  const count = await db.orderItem.count({
    where: {
      productId,
      order: {
        userId,
        status: { in: ["DELIVERED", "REFUNDED"] },
      },
    },
  });
  return count > 0;
}
