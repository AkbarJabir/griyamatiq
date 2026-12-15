import { appendChunk, CHUNK_BYTES } from "@/lib/office/uploads";

/** Terima satu potongan klip (body mentah, ≤ 8 MB). ?id=<uuid>&offset=<byte>. */
export async function POST(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const data = new Uint8Array(await request.arrayBuffer());
    if (data.byteLength === 0 || data.byteLength > CHUNK_BYTES) throw new Error("Ukuran potongan tidak valid.");
    const received = await appendChunk(String(params.get("id")), Number(params.get("offset")), data);
    return Response.json({ ok: true, received });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
