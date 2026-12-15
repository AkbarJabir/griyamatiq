import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { WhatsAppContact } from "@/lib/office/types";
import { graph } from "./graph";

/** WhatsApp Cloud API (resmi): kirim pesan, verifikasi & baca webhook. */

const env = () => ({
  token: process.env.WHATSAPP_ACCESS_TOKEN || process.env.META_ACCESS_TOKEN || "",
  phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
  verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "",
  appSecret: process.env.META_APP_SECRET || "",
});

export function whatsappEnabled() {
  const e = env();
  return Boolean(e.token && e.phoneNumberId && e.verifyToken && e.appSecret);
}

/** Nomor HP lebih diutamakan; BSUID dipakai bila nomor disembunyikan pembeli. */
function recipient(contact: WhatsAppContact) {
  return contact.waId ? { to: contact.waId } : { recipient: contact.userId };
}

async function send(contact: WhatsAppContact, message: object) {
  const e = env();
  await graph(`${e.phoneNumberId}/messages`, {
    token: e.token,
    json: { messaging_product: "whatsapp", recipient_type: "individual", ...recipient(contact), ...message },
  });
}

/** Pesan bebas, hanya bisa dalam 24 jam sejak pesan terakhir pembeli. */
export function sendWhatsAppText(contact: WhatsAppContact, text: string) {
  return send(contact, { type: "text", text: { preview_url: false, body: text.slice(0, 4096) } });
}

/** Template follow-up yang sudah disetujui Meta (wajib di luar jendela 24 jam). */
export function followUpTemplate() {
  const name = process.env.WHATSAPP_FOLLOWUP_TEMPLATE;
  return name ? { name, language: process.env.WHATSAPP_FOLLOWUP_TEMPLATE_LANG || "id" } : undefined;
}

export function sendWhatsAppTemplate(
  contact: WhatsAppContact,
  template: { name: string; language: string },
  params: string[],
) {
  return send(contact, {
    type: "template",
    template: {
      name: template.name,
      language: { code: template.language },
      components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
    },
  });
}

function safeEqual(a: Buffer, b: Buffer) {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Cocokkan header X-Hub-Signature-256 dengan HMAC isi webhook memakai App Secret. */
export function verifySignature(raw: Buffer, header: string | null): boolean {
  const secret = env().appSecret;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(raw).digest();
  return safeEqual(Buffer.from(header.slice("sha256=".length), "hex"), expected);
}

export function verifySubscription(mode: string | null, token: string | null): boolean {
  const expected = env().verifyToken;
  return mode === "subscribe" && Boolean(expected) && safeEqual(Buffer.from(token ?? ""), Buffer.from(expected));
}

export type IncomingWhatsApp = WhatsAppContact & {
  id: string;
  name: string;
  /** Kosong untuk pesan non-teks (gambar, voice note, dll.) */
  text?: string;
  kind: string;
  fromAd: boolean;
};

type WebhookMessage = {
  id: string;
  from?: string;
  from_user_id?: string;
  group_id?: string;
  type: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  referral?: { source_type?: string };
};

type WebhookBody = {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        metadata?: { phone_number_id?: string };
        contacts?: { profile?: { name?: string; username?: string }; wa_id?: string; user_id?: string }[];
        messages?: WebhookMessage[];
        statuses?: { status?: string; errors?: { code?: number; title?: string }[] }[];
      };
    }[];
  }[];
};

const IGNORED = new Set(["reaction", "system", "unsupported", "request_welcome"]);

/** Ambil pesan pembeli & laporan gagal kirim dari isi webhook. */
export function parseWebhook(body: WebhookBody): { messages: IncomingWhatsApp[]; failures: string[] } {
  const messages: IncomingWhatsApp[] = [];
  const failures: string[] = [];
  if (body.object !== "whatsapp_business_account") return { messages, failures };
  for (const change of body.entry?.flatMap((e) => e.changes ?? []) ?? []) {
    const value = change.value;
    if (change.field !== "messages" || value?.metadata?.phone_number_id !== env().phoneNumberId) continue;
    for (const status of value.statuses ?? []) {
      if (status.status === "failed") {
        failures.push(status.errors?.map((e) => `${e.title ?? "gagal"} (${e.code})`).join(", ") || "gagal terkirim");
      }
    }
    for (const msg of value.messages ?? []) {
      if (msg.group_id || IGNORED.has(msg.type)) continue;
      const contact =
        value.contacts?.find((c) => (msg.from_user_id && c.user_id === msg.from_user_id) || (msg.from && c.wa_id === msg.from)) ??
        value.contacts?.[0];
      const text =
        msg.text?.body ?? msg.button?.text ?? msg.interactive?.button_reply?.title ?? msg.interactive?.list_reply?.title;
      messages.push({
        id: msg.id,
        waId: msg.from ?? contact?.wa_id,
        userId: msg.from_user_id ?? contact?.user_id,
        name: contact?.profile?.name || contact?.profile?.username || "Pembeli WhatsApp",
        text,
        kind: msg.type,
        fromAd: msg.referral?.source_type === "ad",
      });
    }
  }
  return { messages, failures };
}
