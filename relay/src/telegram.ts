// Telegram Bot API over HTTPS, no SDK (docs/CONTEXT.md). Every call retries; 429 honours
// retry_after. The token comes from the environment and is never logged.

export type Update = { update_id: number; message?: { chat: { id: number; type: string }; text?: string } };

export class TelegramError extends Error {
  readonly permanent: boolean;
  constructor(message: string, permanent: boolean) {
    super(message);
    this.permanent = permanent;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function telegram(token = process.env.TELEGRAM_BOT_TOKEN) {
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const base = `https://api.telegram.org/bot${token}`;

  async function call<T>(method: string, body: object, timeoutMs = 15_000): Promise<T> {
    let last = "";
    for (let i = 0; i < 5; i++) {
      try {
        const res = await fetch(`${base}/${method}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
        const json = (await res.json()) as { ok: boolean; result?: T; description?: string; parameters?: { retry_after?: number } };
        if (json.ok) return json.result as T;
        last = json.description ?? `HTTP ${res.status}`;
        if (res.status === 429) {
          await sleep((json.parameters?.retry_after ?? 2) * 1000);
          continue;
        }
        // 400 (bad chat, message too long) and 403 (bot blocked by the user) won't succeed on retry.
        if (res.status === 400 || res.status === 403) throw new TelegramError(last, true);
      } catch (err) {
        if (err instanceof TelegramError) throw err;
        last = (err as Error).message;
      }
      await sleep(500 * 2 ** i);
    }
    throw new TelegramError(last, false);
  }

  return {
    send: (chatId: number, text: string) =>
      call<{ message_id: number }>("sendMessage", { chat_id: chatId, text: text.slice(0, 4096), disable_web_page_preview: true }),
    updates: (offset: number, timeoutS = 25) =>
      call<Update[]>("getUpdates", { offset, timeout: timeoutS, allowed_updates: ["message"] }, (timeoutS + 10) * 1000),
    me: () => call<{ username: string }>("getMe", {}),
  };
}

export type Telegram = ReturnType<typeof telegram>;
