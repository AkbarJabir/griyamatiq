import { finishUpload, toVideoClip } from "@/lib/office/uploads";

/** Semua potongan terkirim → konversi klip & buat strip cuplikan. */
export async function POST(request: Request) {
  try {
    const { id, name } = (await request.json()) as { id?: string; name?: string };
    const clip = await finishUpload(String(id), String(name ?? "klip"));
    return Response.json({ ok: true, clip: { ...clip, ...toVideoClip(clip) } });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
