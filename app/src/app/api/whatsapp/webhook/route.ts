import { connection } from "next/server";
import { receiveWhatsApp } from "@/lib/office/engine";
import { addLog, currentRun } from "@/lib/office/store";
import { parseWebhook, verifySignature, verifySubscription } from "@/lib/meta/whatsapp";

/** Webhook WhatsApp Cloud API. Daftarkan URL ini di App Dashboard Meta → WhatsApp → Configuration. */

export async function GET(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  if (!verifySubscription(params.get("hub.mode"), params.get("hub.verify_token"))) {
    return new Response("Forbidden", { status: 403 });
  }
  return new Response(params.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
}

// Meta mengirim ulang webhook yang sama bila balasan lambat; simpan ID pesan yang sudah diproses.
const g = globalThis as unknown as { waSeen?: Set<string> };
const seen = (g.waSeen ??= new Set());

export async function POST(request: Request) {
  const raw = Buffer.from(await request.arrayBuffer());
  if (!verifySignature(raw, request.headers.get("x-hub-signature-256"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  let body: Parameters<typeof parseWebhook>[0];
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const { messages, failures } = parseWebhook(body);
  for (const failure of failures) addLog(currentRun(), "sistem", `WhatsApp gagal terkirim: ${failure}`);
  for (const msg of messages) {
    if (seen.has(msg.id)) continue;
    seen.add(msg.id);
    if (seen.size > 5000) seen.delete(seen.values().next().value!);
    receiveWhatsApp(msg);
  }
  return new Response("OK");
}
