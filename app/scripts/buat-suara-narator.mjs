// Membuat suara narator iklan perumahan dengan Gemini Voice design (sekali saja per proyek Google).
// Suara ini BARU dari deskripsi, bukan tiruan suara orang sungguhan.
// Pakai: node scripts/buat-suara-narator.mjs   (dari folder app, GEMINI_API_KEY sudah ada di .env.local)
// Hasil: ID suara + contoh suara (narator-contoh.wav). Salin ID ke GEMINI_VOICE_ID di .env.local.
import fs from "node:fs";

const key = fs.readFileSync(".env.local", "utf8").match(/^\s*GEMINI_API_KEY\s*=\s*(\S+)/m)?.[1];
if (!key) throw new Error("GEMINI_API_KEY belum ada di .env.local");

const res = await fetch("https://generativelanguage.googleapis.com/v1beta/voices", {
  method: "POST",
  headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
  body: JSON.stringify({
    store: true,
    voice: {
      model: "gemini-3.8-flash-tts",
      type: "prompted",
      display_name: "Narator Iklan Perumahan (Senior)",
      gender: "male",
      language_code: "id-ID",
      prompted: {
        input:
          "A seasoned Indonesian male commercial voice-over announcer in his early 50s with a native Jakarta Indonesian accent. " +
          "Deep, mature, resonant baritone with natural gravitas and trustworthiness, yet energetic and persuasive, " +
          "like Indonesian housing-cluster promo ads on TV and social media. Crisp articulation, confident pacing; he emphasizes prices, down payments and monthly installments with excitement.",
      },
    },
  }),
});
const data = await res.json();
if (!res.ok) throw new Error(`Gagal membuat suara (${res.status}): ${JSON.stringify(data.error ?? data)}`);
if (data.sample_audio?.data) fs.writeFileSync("narator-contoh.wav", Buffer.from(data.sample_audio.data, "base64"));
console.log(`GEMINI_VOICE_ID=${data.id}`);

