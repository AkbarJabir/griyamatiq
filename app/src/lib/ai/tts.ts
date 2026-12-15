import "server-only";

/**
 * Suara narator (VO) lewat Gemini. Ada dua mode (`GEMINI_TTS_MODE`):
 * - `tts` (bawaan): Gemini TTS dengan suara khusus Voice design (`GEMINI_VOICE_ID`). Kuota gratis per model
 *   3 permintaan/menit & 10/hari, jadi seluruh naskah direkam dalam SATU permintaan lalu dipotong per adegan,
 *   dan otomatis pindah dari Flash-Lite ke Flash bila kuota habis.
 * - `live`: Gemini Live API (`gemini-3.8-live`, kuota gratis unlimited, suara bawaan `Fenrir`). Cocok dipakai
 *   saat tahap pengembangan agar kuota TTS tidak cepat habis; setiap baris dibacakan bergiliran dalam satu koneksi.
 */

import { findLineBoundaries, slicePcm } from "./split-voice";

const API = "https://generativelanguage.googleapis.com/v1beta/interactions";
const LIVE_WS_API =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";
const SAMPLE_RATE = 24_000;
const DEFAULT_MODELS = "gemini-3.8-flash-lite-tts,gemini-3.8-flash-tts";
const DEFAULT_LIVE_MODEL = "models/gemini-3.8-live";
/** Cadangan bila belum ada suara hasil Voice design (dan suara bawaan mode `live`). */
const FALLBACK_VOICE = "Fenrir";
const BASE_STYLE =
  "high-energy, enthusiastic Indonesian TV commercial announcer for a housing promo, lively and smiling, dynamic pitch";
const LIVE_SYSTEM_PROMPT =
  "Kamu adalah pembaca naskah voice-over iklan properti Indonesia yang energik dan ramah. " +
  "Untuk setiap pesan pengguna, HANYA bacakan teks naskah yang diminta PERSIS kata per kata dalam Bahasa Indonesia. " +
  "Jangan menambah komentar, pembukaan, penutup, atau menjawab pertanyaan.";

export type VoiceLine = { text: string; style?: string };

export const ttsEnabled = () => Boolean(process.env.GEMINI_API_KEY);
export const ttsMode = (): "live" | "tts" =>
  process.env.GEMINI_TTS_MODE?.trim().toLowerCase() === "live" ? "live" : "tts";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Naskah yang sama tidak direkam ulang (hemat kuota & waktu saat video disusun ulang).
// Simpan per mode+suara+naskah dalam bentuk potongan PCM per baris.
const g = globalThis as unknown as { ttsPartsCache?: Map<string, Promise<Buffer[]>> };
const cache: Map<string, Promise<Buffer[]>> = (g.ttsPartsCache ??= new Map());

class QuotaError extends Error {
  constructor(
    message: string,
    readonly retryMs?: number,
  ) {
    super(message);
  }
}

async function requestPcmFrom(model: string, lines: VoiceLine[]): Promise<Buffer> {
  const res = await fetch(API, {
    method: "POST",
    headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      input: [
        {
          type: "user_input",
          content: lines.map((line, i) => ({
            type: "text",
            text: i < lines.length - 1 ? `${line.text} <long pause>` : line.text,
            annotations: [{ type: "speech_metadata", style: [BASE_STYLE, line.style].filter(Boolean).join(", ") }],
          })),
        },
      ],
      response_format: { type: "audio", mime_type: "audio/l16", sample_rate: SAMPLE_RATE },
      generation_config: { speech_config: [{ voice: process.env.GEMINI_VOICE_ID || FALLBACK_VOICE }] },
    }),
    signal: AbortSignal.timeout(90_000),
  }).catch((err: unknown) => {
    // Koneksi putus sesaat ("fetch failed") dicoba ulang seperti batas per menit, bukan langsung gagal.
    if (err instanceof TypeError) throw new QuotaError(`${model} koneksi gagal`, 3_000);
    throw err;
  });
  if (res.status === 429 || res.status >= 500) {
    const body = await res.text();
    const hint = body.match(/retry in (\d+(?:\.\d+)?)s/i);
    throw new QuotaError(`${model} ${res.status}`, hint ? Number(hint[1]) * 1000 + 1000 : undefined);
  }
  const data = (await res.json()) as {
    steps?: { content?: { type: string; data?: string }[] }[];
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(`Gemini TTS ${res.status}: ${data.error?.message ?? "gagal"}`);
  const audio = data.steps?.flatMap((s) => s.content ?? []).filter((c) => c.type === "audio" && c.data) ?? [];
  if (audio.length === 0) throw new Error("Gemini TTS tidak mengembalikan audio.");
  return Buffer.concat(audio.map((a) => Buffer.from(a.data!, "base64")));
}

/** Coba model satu per satu; bila semua kena batas per menit, tunggu sekali lalu ulangi. */
async function requestPcm(lines: VoiceLine[]): Promise<Buffer> {
  const models = (process.env.GEMINI_TTS_MODELS || DEFAULT_MODELS).split(",").map((m) => m.trim()).filter(Boolean);
  let wait: number | undefined;
  for (let round = 0; round < 2; round++) {
    for (const model of models) {
      try {
        return await requestPcmFrom(model, lines);
      } catch (err) {
        if (!(err instanceof QuotaError)) throw err;
        wait = Math.min(wait ?? Infinity, err.retryMs ?? 20_000);
      }
    }
    if (round === 0) await sleep(Math.min(wait ?? 20_000, 60_000));
  }
  throw new Error("Kuota Gemini TTS habis atau koneksi gagal untuk semua model (kuota reset pukul 15.00 WIB).");
}

/** Buang hening di awal & akhir (sisakan 60 ms) agar suara pas dengan awal adegan. */
function trimSilence(pcm: Buffer): Buffer {
  const samples = pcm.length >> 1;
  const loud = (i: number) => Math.abs(pcm.readInt16LE(i * 2)) > 800;
  let start = 0;
  while (start < samples && !loud(start)) start++;
  let end = samples - 1;
  while (end > start && !loud(end)) end--;
  const pad = Math.round(SAMPLE_RATE * 0.06);
  return pcm.subarray(Math.max(0, start - pad) * 2, Math.min(samples, end + pad) * 2);
}

function toWav(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/**
 * Rekam tiap baris naskah lewat Gemini Live API dalam SATU sesi WebSocket (kuota unlimited).
 * Audio tiap baris langsung terpisah per giliran sehingga tidak perlu ditebak titik potongnya.
 */
function requestLiveOnce(lines: VoiceLine[], model: string, voice: string): Promise<Buffer[]> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${LIVE_WS_API}?key=${encodeURIComponent(process.env.GEMINI_API_KEY!)}`);
    const parts: Buffer[] = [];
    let chunks: Buffer[] = [];
    let idx = 0;
    let done = false;

    const finish = (err?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {}
      if (err) reject(err);
      else resolve(parts);
    };

    const timer = setTimeout(
      () => finish(new Error("Gemini Live API terlalu lama merespons.")),
      Math.max(90_000, lines.length * 25_000),
    );

    const sendNext = () => {
      chunks = [];
      ws.send(
        JSON.stringify({
          clientContent: {
            turns: [{ role: "user", parts: [{ text: `Bacakan persis teks berikut:\n${lines[idx].text}` }] }],
            turnComplete: true,
          },
        }),
      );
    };

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          setup: {
            model: model.startsWith("models/") ? model : `models/${model}`,
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
            },
            systemInstruction: { parts: [{ text: LIVE_SYSTEM_PROMPT }] },
          },
        }),
      );
    };

    ws.onmessage = async (ev) => {
      try {
        const raw =
          typeof ev.data === "string"
            ? ev.data
            : ev.data instanceof Blob
              ? await ev.data.text()
              : Buffer.from(ev.data as ArrayBuffer).toString();
        const msg = JSON.parse(raw) as {
          setupComplete?: unknown;
          error?: { message?: string };
          serverContent?: {
            modelTurn?: { parts?: { inlineData?: { data?: string } }[] };
            turnComplete?: boolean;
          };
        };
        if (msg.error) {
          finish(new Error(`Gemini Live API: ${msg.error.message ?? "gagal"}`));
          return;
        }
        if (msg.setupComplete) {
          sendNext();
          return;
        }
        for (const p of msg.serverContent?.modelTurn?.parts ?? []) {
          if (p.inlineData?.data) chunks.push(Buffer.from(p.inlineData.data, "base64"));
        }
        if (msg.serverContent?.turnComplete) {
          const pcm = Buffer.concat(chunks);
          if (pcm.length === 0) {
            finish(new Error(`Gemini Live API tidak mengembalikan audio untuk baris ${idx + 1}.`));
            return;
          }
          parts.push(pcm);
          idx++;
          if (idx < lines.length) sendNext();
          else finish();
        }
      } catch (err) {
        finish(err instanceof Error ? err : new Error(String(err)));
      }
    };

    ws.onerror = () => finish(new Error("Koneksi WebSocket Gemini Live API gagal."));
    ws.onclose = (ev) => {
      if (!done) finish(new Error(`Koneksi Gemini Live API terputus (${ev.code}${ev.reason ? `: ${ev.reason}` : ""}).`));
    };
  });
}

async function requestLiveParts(lines: VoiceLine[]): Promise<Buffer[]> {
  const model = process.env.GEMINI_LIVE_MODEL?.trim() || DEFAULT_LIVE_MODEL;
  const voice = process.env.GEMINI_LIVE_VOICE?.trim() || FALLBACK_VOICE;
  try {
    return await requestLiveOnce(lines, model, voice);
  } catch {
    await sleep(3_000);
    return requestLiveOnce(lines, model, voice);
  }
}

/**
 * Rekam semua baris naskah lalu kembalikan WAV + durasi (detik) untuk setiap baris.
 * Mode `live`: tiap baris direkam bergiliran di satu sesi (unlimited). Mode `tts`: satu permintaan lalu dipotong.
 */
export async function speakLines(lines: VoiceLine[]): Promise<{ wav: Buffer; seconds: number }[]> {
  const mode = ttsMode();
  const voice =
    mode === "live"
      ? process.env.GEMINI_LIVE_VOICE?.trim() || FALLBACK_VOICE
      : process.env.GEMINI_VOICE_ID?.trim() || FALLBACK_VOICE;
  const model =
    mode === "live"
      ? process.env.GEMINI_LIVE_MODEL?.trim() || DEFAULT_LIVE_MODEL
      : process.env.GEMINI_TTS_MODELS?.trim() || DEFAULT_MODELS;
  const key = JSON.stringify([mode, model, voice, lines]);
  let job = cache.get(key);
  if (!job) {
    job =
      mode === "live"
        ? requestLiveParts(lines)
        : requestPcm(lines).then((pcm) => {
            const cuts = findLineBoundaries(
              pcm,
              SAMPLE_RATE,
              lines.map((l) => l.text.length),
            );
            return slicePcm(pcm, SAMPLE_RATE, cuts);
          });
    job.catch(() => cache.delete(key));
    cache.set(key, job);
  }
  const parts = await job;
  return parts.map((part) => {
    const trimmed = trimSilence(part);
    return { wav: toWav(trimmed), seconds: trimmed.length / 2 / SAMPLE_RATE };
  });
}
