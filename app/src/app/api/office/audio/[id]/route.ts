import { connection } from "next/server";
import { audio } from "@/lib/office/store";

/** Rekaman VO satu adegan (WAV). Mendukung Range agar pemutar video bisa melompat ke detik mana pun. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await ctx.params;
  const wav = audio().get(id);
  if (!wav) return new Response("Audio tidak ditemukan", { status: 404 });
  const size = wav.length;
  const headers = { "Content-Type": "audio/wav", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600" };
  const range = request.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  if (range && (range[1] || range[2])) {
    // "bytes=-N" = N byte terakhir
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    return new Response(new Uint8Array(wav.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(new Uint8Array(wav), { headers: { ...headers, "Content-Length": String(size) } });
}
