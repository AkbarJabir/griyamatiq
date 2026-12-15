import { connection } from "next/server";
import QRCode from "qrcode";
import { telegramBotUsername } from "@/lib/telegram/bot";

/** Halaman QR untuk ditampilkan saat demo: juri scan → langsung chat ke bot (Agen CS). */
export async function GET() {
  await connection();
  const username = (telegramBotUsername() ?? "").replace(/[^\w]/g, "");
  if (!username) return new Response("Bot Telegram belum aktif.", { status: 404 });
  const url = `https://t.me/${username}?start=demo`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#0f172a", light: "#ffffff" } });
  const html = `<!doctype html>
<html lang="id">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Chat dengan Agen CS</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0f172a;font-family:system-ui,sans-serif;color:#fff;text-align:center">
  <main>
    <h1 style="font-size:32px;margin:0 0 8px">Scan untuk chat dengan Agen CS</h1>
    <p style="font-size:18px;color:#94a3b8;margin:0 0 24px">Tanyakan apa saja soal rumah ini, seperti pembeli sungguhan</p>
    <div style="width:min(70vh,80vw);background:#fff;padding:24px;border-radius:24px;margin:0 auto">${svg}</div>
    <p style="font-size:22px;margin:24px 0 0">t.me/${username}</p>
  </main>
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
