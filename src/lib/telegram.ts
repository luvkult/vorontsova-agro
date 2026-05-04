import "server-only";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_ADMIN_CHAT_ID;

export function isTelegramConfigured(): boolean {
  return Boolean(TOKEN && CHAT_ID);
}

// Send a one-shot Markdown message to the configured admin chat. Best-effort:
// failures are logged and swallowed — Telegram is a notification convenience,
// not a system of record.
export async function sendAdminMessage(text: string, opts?: {
  parseMode?: "Markdown" | "MarkdownV2" | "HTML";
  disablePreview?: boolean;
  replyMarkup?: object;
}): Promise<{ ok: boolean; messageId?: number }> {
  if (!isTelegramConfigured()) return { ok: false };
  try {
    const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: CHAT_ID,
        text,
        parse_mode: opts?.parseMode ?? "HTML",
        disable_web_page_preview: opts?.disablePreview ?? true,
        reply_markup: opts?.replyMarkup,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn("[telegram] sendMessage failed:", res.status, await res.text());
      return { ok: false };
    }
    const json = (await res.json()) as { ok: boolean; result?: { message_id?: number } };
    return { ok: json.ok, messageId: json.result?.message_id };
  } catch (err) {
    console.warn("[telegram] sendMessage threw:", err);
    return { ok: false };
  }
}

// Escape HTML special chars for Telegram's HTML parse mode.
export function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
