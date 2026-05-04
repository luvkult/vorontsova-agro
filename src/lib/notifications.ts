import { db } from "./db";
import type { NotificationType } from "@/generated/prisma/enums";

export type CreateNotificationInput = {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string | null;
};

// Per-user notification cap. Anything older than the Nth most-recent row is
// pruned on every create. Inbox stays focused on actionable / recent items
// — the kind of cap WB / Ozon / Yandex Маркет use (~30-50). Lower bound
// keeps the bell dropdown lightweight (one query, no pagination).
const MAX_PER_USER = 30;

// Create one notification row. Safe to call from inside transactional email
// flows — fails silently in dev if userId is not found.
export async function createNotification(input: CreateNotificationInput) {
  try {
    await db.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        link: input.link ?? null,
      },
    });
    // Prune everything past the cap. `findMany + skip` is fine: notifications
    // are tiny and we read at most one query of MAX_PER_USER ids.
    const overflow = await db.notification.findMany({
      where: { userId: input.userId },
      orderBy: { createdAt: "desc" },
      skip: MAX_PER_USER,
      select: { id: true },
    });
    if (overflow.length > 0) {
      await db.notification.deleteMany({
        where: { id: { in: overflow.map((n) => n.id) } },
      });
    }
  } catch (e) {
    console.error("[notifications] create failed:", e);
  }
}

export async function clearAllNotifications(userId: string) {
  await db.notification.deleteMany({ where: { userId } });
}

export async function getRecentNotifications(userId: string, limit = 10) {
  return db.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export async function getUnreadCount(userId: string): Promise<number> {
  return db.notification.count({ where: { userId, read: false } });
}

export async function markAllRead(userId: string) {
  await db.notification.updateMany({
    where: { userId, read: false },
    data: { read: true },
  });
}

export async function markRead(userId: string, id: string) {
  await db.notification.updateMany({
    where: { id, userId },
    data: { read: true },
  });
}

export async function deleteNotification(userId: string, id: string) {
  await db.notification.deleteMany({ where: { id, userId } });
}
