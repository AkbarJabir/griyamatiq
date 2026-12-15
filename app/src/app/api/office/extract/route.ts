import { MAX_IMAGE_CHARS, MAX_IMAGES, MAX_INFO_CHARS, readListingInfo, toAiImage } from "@/lib/office/extract";

/** Langkah 1 form listing: AI membaca info perumahan + gambar, hasilnya dicek sales sebelum dikirim. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { info?: unknown; images?: unknown };
    const info = String(body.info ?? "").trim().slice(0, MAX_INFO_CHARS);
    if (!info) throw new Error("Info perumahan masih kosong.");
    const images = (Array.isArray(body.images) ? body.images : []).map(String);
    if (images.length > MAX_IMAGES) throw new Error(`Maksimal ${MAX_IMAGES} gambar.`);
    if (images.some((src) => src.length > MAX_IMAGE_CHARS)) throw new Error("Ada gambar yang terlalu besar.");
    const draft = await readListingInfo(info, await Promise.all(images.map(toAiImage)));
    return Response.json({ ok: true, draft });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
