import "server-only";

/**
 * Telegram Bot API (resmi, gratis). Dipakai untuk demo: pembeli chat ke bot dari HP-nya,
 * akun Telegram sales menerima notifikasi dan bisa membalas. Pesan dibaca dengan long polling,
 * jadi server tidak perlu dibuka ke internet.
 */

const token = () => process.env.TELEGRAM_BOT_TOKEN?.trim() || "";

export const telegramEnabled = () => Boolean(token());

export type TelegramUser = { id: number; is_bot: boolean; first_name: string; last_name?: string; username?: string };

export type TelegramMessage = {
  message_id: number;
  from?: TelegramUser;
  chat: { id: number; type: string };
  text?: string;
  caption?: string;
  reply_to_message?: { message_id: number };
  photo?: unknown;
  voice?: unknown;
  audio?: unknown;
  video?: unknown;
  video_note?: unknown;
  document?: unknown;
  sticker?: unknown;
  location?: unknown;
  contact?: unknown;
};

type Update = { update_id: number; message?: TelegramMessage };

class TelegramError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
  }
}

async function call<T>(method: string, body: object = {}, signal?: AbortSignal): Promise<T> {
  // URL berisi token, jadi pesan error sengaja tidak menyertakan URL.
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(30_000),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  if (!data.ok) throw new TelegramError(`Telegram API: ${data.description ?? `HTTP ${res.status}`}`, res.status);
  return data.result as T;
}

/** Akun sales diisi di TELEGRAM_SALES: username (tanpa @) atau ID angka. */
export function isSalesAccount(user: TelegramUser | undefined): boolean {
  const setting = (process.env.TELEGRAM_SALES ?? "").trim().replace(/^@/, "");
  if (!user || !setting) return false;
  return /^\d+$/.test(setting) ? String(user.id) === setting : user.username?.toLowerCase() === setting.toLowerCase();
}

export const fullName = (user: TelegramUser | undefined) =>
  [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim() || "Pembeli Telegram";

const SEND_RETRY_DELAYS_MS = [1_000, 2_500];

function isRetryableTelegramError(err: unknown): boolean {
  if (err instanceof TelegramError) {
    return err.code === 429 || (err.code !== undefined && err.code >= 500);
  }
  return true;
}

export async function sendTelegramText(chatId: number, text: string, opts: { replyTo?: number } = {}) {
  const body = {
    chat_id: chatId,
    text: text.slice(0, 4096),
    ...(opts.replyTo && { reply_parameters: { message_id: opts.replyTo, allow_sending_without_reply: true } }),
  };
  let lastErr: unknown;
  for (let attempt = 0; attempt <= SEND_RETRY_DELAYS_MS.length; attempt++) {
    try {
      return await call<{ message_id: number }>("sendMessage", body, AbortSignal.timeout(15_000));
    } catch (err) {
      lastErr = err;
      if (attempt === SEND_RETRY_DELAYS_MS.length || !isRetryableTelegramError(err)) throw err;
      await wait(SEND_RETRY_DELAYS_MS[attempt]);
    }
  }
  throw lastErr;
}

/** Tampilkan "sedang mengetik…" di HP pembeli selama Agen CS menulis balasan. */
export function sendTyping(chatId: number) {
  return call("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
}

type Poller = {
  stop: () => void;
  offset: number;
  handler: (msg: TelegramMessage) => void;
  onError: (err: unknown) => void;
  username?: string;
};

// Disimpan di globalThis agar hot reload `next dev` tidak menjalankan dua polling sekaligus
// (Telegram menolak getUpdates ganda dengan error 409).
const g = globalThis as unknown as { telegramPoller?: Poller };
let started = false;

export const telegramBotUsername = () => g.telegramPoller?.username;

/** Perbarui handler poller yang sedang berjalan agar selalu memakai kode terbaru saat hot reload. */
export function refreshTelegramHandler(
  onMessage: (msg: TelegramMessage) => void,
  onError: (err: unknown) => void,
) {
  if (!g.telegramPoller) return;
  g.telegramPoller.handler = onMessage;
  g.telegramPoller.onError = onError;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Mulai membaca pesan masuk. Aman dipanggil berkali-kali; handler selalu memakai versi terbaru. */
export function startTelegramPolling(opts: {
  onMessage: (msg: TelegramMessage) => void;
  onError: (err: unknown) => void;
  onReady: (username: string) => void;
}) {
  if (!telegramEnabled()) return;
  if (g.telegramPoller) {
    g.telegramPoller.handler = opts.onMessage;
    g.telegramPoller.onError = opts.onError;
  }
  if (started) return;
  started = true;

  const previous = g.telegramPoller;
  previous?.stop();
  const controller = new AbortController();
  let running = true;
  const poller: Poller = {
    stop: () => {
      running = false;
      controller.abort();
    },
    offset: previous?.offset ?? 0,
    handler: opts.onMessage,
    onError: opts.onError,
    username: previous?.username,
  };
  g.telegramPoller = poller;

  void (async () => {
    while (running && !poller.username) {
      try {
        // Polling tidak bisa dipakai bila bot pernah diberi webhook.
        await call("deleteWebhook");
        poller.username = (await call<TelegramUser>("getMe")).username ?? "";
      } catch (err) {
        if (!running) return;
        poller.onError(err);
        await wait(5_000);
      }
    }
    if (!running) return;
    opts.onReady(poller.username ?? "");
    while (running) {
      try {
        const updates = await call<Update[]>(
          "getUpdates",
          { offset: poller.offset, timeout: 25, allowed_updates: ["message"] },
          AbortSignal.any([controller.signal, AbortSignal.timeout(40_000)]),
        );
        for (const update of updates) {
          poller.offset = update.update_id + 1;
          if (!update.message) continue;
          try {
            poller.handler(update.message);
          } catch (err) {
            poller.onError(err);
          }
        }
      } catch (err) {
        if (!running) return;
        // Long polling yang habis waktu karena koneksi lambat itu wajar, cukup ulangi.
        if (err instanceof Error && err.name === "TimeoutError") continue;
        const conflict = err instanceof TelegramError && err.code === 409;
        if (!conflict) poller.onError(err);
        await wait(conflict ? 1_000 : 5_000);
      }
    }
  })();
}
