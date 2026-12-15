import { connection } from "next/server";
import { MAP_ZOOM, renderMap } from "@/lib/office/map-image";

const ZOOMS: number[] = Object.values(MAP_ZOOM);

/** Gambar peta untuk adegan lokasi video. Hanya zoom & wilayah Indonesia yang dipakai video, agar tidak disalahgunakan. */
export async function GET(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  const z = Number(params.get("z"));
  if (!(lat >= -11 && lat <= 6 && lon >= 95 && lon <= 141) || !ZOOMS.includes(z)) {
    return new Response("Parameter peta tidak valid", { status: 400 });
  }
  try {
    const png = await renderMap({ lat, lon }, z);
    return new Response(png, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
  } catch (err) {
    return new Response(`Gagal membuat peta: ${err instanceof Error ? err.message : err}`, { status: 502 });
  }
}
