import "server-only";
import { ImageResponse } from "next/og";

/**
 * Peta lokasi untuk adegan "lokasi" di video: cari koordinat lewat Nominatim, lalu susun tile OpenStreetMap
 * menjadi satu gambar 1080×1920. Mengikuti kebijakan OSM: User-Agent jelas, maks 2 unduhan paralel, hasil di-cache.
 */

const USER_AGENT = "AIVirtualOffice-demo/0.1 (prototipe kantor agen properti)";
export const MAP_SIZE = { width: 1080, height: 1920 };
/** Tile 256 px digambar 2× agar label jalan terbaca di layar HP. */
const TILE = 512;
export const MAP_ZOOM = { far: 11, near: 15 } as const;

export type GeoPoint = { lat: number; lon: number };

const g = globalThis as unknown as {
  geoCache?: Map<string, GeoPoint | null>;
  tileCache?: Map<string, string>;
  mapCache?: Map<string, Promise<ArrayBuffer>>;
};
const geoCache = (g.geoCache ??= new Map());
const tileCache = (g.tileCache ??= new Map());
const mapCache = (g.mapCache ??= new Map());

/** "Bekasi Timur" → koordinat pusat area. Titik area, bukan alamat rumah, jadi privasi pemilik tetap aman. */
export async function geocode(query: string): Promise<GeoPoint | undefined> {
  const key = query.trim().toLowerCase();
  if (geoCache.has(key)) return geoCache.get(key) ?? undefined;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=id&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const [hit] = (await res.json()) as { lat: string; lon: string }[];
  const point = hit ? { lat: Number(hit.lat), lon: Number(hit.lon) } : null;
  geoCache.set(key, point);
  return point ?? undefined;
}

async function tileDataUrl(z: number, x: number, y: number): Promise<string> {
  const key = `${z}/${x}/${y}`;
  const cached = tileCache.get(key);
  if (cached) return cached;
  const res = await fetch(`https://tile.openstreetmap.org/${key}.png`, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Tile ${key}: ${res.status}`);
  const url = `data:image/png;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  tileCache.set(key, url);
  return url;
}

/** Jalankan `fn` untuk semua item dengan maksimal `limit` sekaligus. */
async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

async function drawMap({ lat, lon }: GeoPoint, zoom: number): Promise<ArrayBuffer> {
  // Posisi titik dalam piksel dunia (proyeksi Web Mercator), dengan ukuran tile TILE.
  const world = 2 ** zoom * TILE;
  const rad = (lat * Math.PI) / 180;
  const cx = ((lon + 180) / 360) * world;
  const cy = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * world;
  const left = cx - MAP_SIZE.width / 2;
  const top = cy - MAP_SIZE.height / 2;

  const tiles: { x: number; y: number }[] = [];
  for (let y = Math.floor(top / TILE); y <= Math.floor((top + MAP_SIZE.height) / TILE); y++) {
    for (let x = Math.floor(left / TILE); x <= Math.floor((left + MAP_SIZE.width) / TILE); x++) tiles.push({ x, y });
  }
  const images = await pool(tiles, 2, (t) => tileDataUrl(zoom, t.x, t.y));

  const response = new ImageResponse(
    (
      <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", backgroundColor: "#e5e7eb" }}>
        {tiles.map((t, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${t.x}-${t.y}`}
            src={images[i]}
            alt=""
            width={TILE}
            height={TILE}
            style={{ position: "absolute", left: Math.round(t.x * TILE - left), top: Math.round(t.y * TILE - top) }}
          />
        ))}
      </div>
    ),
    MAP_SIZE,
  );
  return response.arrayBuffer();
}

/** Gambar peta PNG berpusat di titik. Hasil di-cache, jadi permintaan berulang tidak mengunduh tile lagi. */
export function renderMap(point: GeoPoint, zoom: number): Promise<ArrayBuffer> {
  const key = `${point.lat.toFixed(5)},${point.lon.toFixed(5)},${zoom}`;
  let job = mapCache.get(key);
  if (!job) {
    job = drawMap(point, zoom);
    job.catch(() => mapCache.delete(key));
    mapCache.set(key, job);
  }
  return job;
}

export function mapUrl(point: GeoPoint, zoom: number): string {
  return `/api/office/map?lat=${point.lat.toFixed(5)}&lon=${point.lon.toFixed(5)}&z=${zoom}`;
}

/** Siapkan gambar peta jauh & dekat. `point` (dari link Google Maps) = titik persis; tanpa itu nama lokasi dicari. */
export async function prepareMap(location: string, point?: GeoPoint): Promise<{ far: string; near: string } | undefined> {
  point ??= await geocode(location);
  if (!point) return undefined;
  await renderMap(point, MAP_ZOOM.far);
  await renderMap(point, MAP_ZOOM.near);
  return { far: mapUrl(point, MAP_ZOOM.far), near: mapUrl(point, MAP_ZOOM.near) };
}
