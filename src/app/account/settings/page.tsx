import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  DEFAULT_NOTIFICATION_PREFS,
  type NotificationPrefs,
} from "@/lib/notification-prefs";
import { NotificationsForm } from "./notifications-form";
import { SoundMuteToggle } from "@/components/sound-mute-toggle";

export const metadata = { title: "Настройки" };

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { notificationsPrefs: true },
  });
  const stored = (user?.notificationsPrefs as NotificationPrefs | null) ?? null;
  const prefs: NotificationPrefs = { ...DEFAULT_NOTIFICATION_PREFS, ...(stored ?? {}) };

  return (
    <section className="space-y-6">
      <div>
        <h2 className="font-heading text-xl font-semibold">Уведомления</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Выберите, какие сообщения хотите получать. Согласие можно отозвать в
          любой момент (152-ФЗ ст. 9).
        </p>
      </div>
      <NotificationsForm defaults={prefs} />

      <div className="space-y-2">
        <h3 className="font-heading text-base font-semibold">В браузере</h3>
        <SoundMuteToggle />
      </div>
    </section>
  );
}
