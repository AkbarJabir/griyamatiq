import { resolveMapsLink } from "@/lib/office/maps-link";

/** Baca titik koordinat dari link Google Maps (dipakai form listing untuk konfirmasi langsung). */
export async function POST(request: Request) {
  try {
    const { url } = (await request.json()) as { url?: string };
    const point = await resolveMapsLink(String(url ?? "").slice(0, 2000));
    return Response.json({ ok: true, ...point });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
