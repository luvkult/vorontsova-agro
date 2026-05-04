"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import {
  clearAllNotifications,
  deleteNotification,
  getRecentNotifications,
  getUnreadCount,
  markAllRead,
  markRead,
} from "@/lib/notifications";

export async function fetchNotificationsAction(limit = 10) {
  const session = await auth();
  if (!session?.user?.id) return { items: [], unread: 0 };
  const [items, unread] = await Promise.all([
    getRecentNotifications(session.user.id, limit),
    getUnreadCount(session.user.id),
  ]);
  return { items, unread };
}

export async function markAllReadAction() {
  const session = await auth();
  if (!session?.user?.id) return;
  await markAllRead(session.user.id);
  revalidatePath("/account/notifications");
}

export async function markReadAction(id: string) {
  const session = await auth();
  if (!session?.user?.id) return;
  await markRead(session.user.id, id);
  revalidatePath("/account/notifications");
}

export async function deleteNotificationAction(id: string) {
  const session = await auth();
  if (!session?.user?.id) return;
  await deleteNotification(session.user.id, id);
  revalidatePath("/account/notifications");
}

export async function clearAllNotificationsAction() {
  const session = await auth();
  if (!session?.user?.id) return;
  await clearAllNotifications(session.user.id);
  revalidatePath("/account/notifications");
}
