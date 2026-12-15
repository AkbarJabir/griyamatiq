import { generateJson, getAi } from "@/lib/ai";

/** Cek cepat apakah penyedia AI tersambung. Buka /api/ai/ping di browser. */
export async function GET() {
  const started = Date.now();
  try {
    const result = await generateJson<{ balasan: string }>({
      system: "Kamu agen CS properti yang ramah. Jawab singkat dalam Bahasa Indonesia.",
      prompt: 'Calon pembeli bertanya: "Masih ada rumahnya?". Format: {"balasan": string}',
    });
    return Response.json({ ok: true, provider: getAi().name, ms: Date.now() - started, result });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
