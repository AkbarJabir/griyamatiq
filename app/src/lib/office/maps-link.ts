import "server-only";
import { geocode, type GeoPoint } from "./map-image";

/**
 * Baca titik koordinat dari link Google Maps yang ditempel agen properti. Format yang dikenali:
 * - link tempat:     .../maps/place/Nama/@-6.24,107.01,17z/data=...!3d-6.2468!4d107.0181  (pin tempat diutamakan)
 * - link koordinat:  .../maps?q=-6.2468,107.0181  atau  .../maps/@-6.2468,107.0181,15z
 * - link pendek:     https://maps.app.goo.gl/xxxx  atau  https://goo.gl/maps/xxxx (diikuti redirect-nya)
 * - koordinat saja:  -6.2468, 107.0181
 */

const SHORT_HOSTS = new Set(["maps.app.goo.gl", "goo.gl"]);
const isGoogleMapsHost = (host: string) =>
  /(^|\.)google\.(com|co\.id)$/.test(host) || host === "maps.google.com" || host === "maps.google.co.id";

/** Batas wilayah Indonesia, sama dengan yang diterima endpoint peta video. */
export const inIndonesia = ({ lat, lon }: GeoPoint) => lat >= -11 && lat <= 6 && lon >= 95 && lon <= 141;

function pointFrom(text: string): GeoPoint | undefined {
  const decoded = decodeURIComponent(text);
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination|center)=(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/,
  ];
  for (const re of patterns) {
    const m = decoded.match(re);
    if (m) return { lat: Number(m[1]), lon: Number(m[2]) };
  }
  return undefined;
}

/** Nama tempat di link (mis. /maps/place/Perumahan+X/ atau ?q=Perumahan+X) untuk dicari bila tidak ada koordinat. */
function placeName(url: URL): string | undefined {
  const fromPath = url.pathname.match(/\/maps\/(?:place|search)\/([^/]+)/)?.[1];
  const raw = fromPath ?? url.searchParams.get("q") ?? url.searchParams.get("query") ?? undefined;
  const name = raw && decodeURIComponent(raw.replace(/\+/g, " ")).trim();
  return name || undefined;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Link berbagi dari HP biasanya hanya berisi nama + alamat tempat ("Perumahan X Kantor Pemasaran, Jl. ..., Bekasi").
 * Nama lengkap sering tak dikenal OpenStreetMap, jadi dicoba dari yang paling spesifik lalu dipendekkan bertahap.
 */
async function geocodePlace(name: string): Promise<GeoPoint | undefined> {
  const parts = name.split(",").map((p) => p.trim()).filter(Boolean);
  const words = (parts[0] ?? "").split(/\s+/);
  const candidates = [
    name,
    ...Array.from({ length: Math.max(0, words.length - 1) }, (_, i) => words.slice(0, words.length - i).join(" ")),
    parts.slice(1).join(", "),
  ].filter((q, i, all) => q.split(/\s+/).length >= 2 && all.indexOf(q) === i);
  for (const [i, q] of candidates.slice(0, 6).entries()) {
    if (i > 0) await sleep(1100); // kebijakan Nominatim: maks. 1 permintaan per detik
    const point = await geocode(q).catch(() => undefined);
    if (point) return point;
  }
  return undefined;
}

/** Ikuti redirect link pendek, hanya ke domain Google (aman dari penyalahgunaan URL). */
async function expand(url: URL): Promise<URL> {
  let current = url;
  for (let hop = 0; hop < 5 && SHORT_HOSTS.has(current.hostname); hop++) {
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(8000) });
    const next = res.headers.get("location");
    if (!next) break;
    current = new URL(next, current);
    if (!SHORT_HOSTS.has(current.hostname) && !isGoogleMapsHost(current.hostname)) {
      throw new Error("Link pendek tidak mengarah ke Google Maps.");
    }
  }
  return current;
}

/** Halaman tempat Google (dari link berbagi tanpa koordinat) memuat titik pin di gambar pratinjau: staticmap?center=lat,lon. */
function pointFromPage(html: string | undefined): GeoPoint | undefined {
  const m = html?.match(/staticmap\?center=(-?\d+(?:\.\d+)?)(?:%2C|,)(-?\d+(?:\.\d+)?)/i);
  return m ? { lat: Number(m[1]), lon: Number(m[2]) } : undefined;
}

async function fetchPage(url: URL): Promise<string | undefined> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Accept-Language": "id" },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
  return res?.ok ? (await res.text()).slice(0, 1_000_000) : undefined;
}

/** `exact` = koordinat ada di link atau halaman tempat (pin persis); false = diperkirakan dari nama tempat di link. */
export type MapsLinkPoint = GeoPoint & { exact: boolean; place?: string };

export async function resolveMapsLink(input: string): Promise<MapsLinkPoint> {
  const text = input.trim();
  const looksLikeUrl = /^https?:\/\//i.test(text);
  let point = looksLikeUrl ? undefined : pointFrom(text);
  let exact = true;
  let place: string | undefined;
  if (!point) {
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      throw new Error("Tempel link Google Maps (mis. https://maps.app.goo.gl/...) atau koordinat seperti -6.2468, 107.0181.");
    }
    if (!SHORT_HOSTS.has(url.hostname) && !isGoogleMapsHost(url.hostname)) {
      throw new Error("Link harus dari Google Maps.");
    }
    url = await expand(url);
    point = pointFrom(url.href) ?? pointFromPage(await fetchPage(url));
    if (!point) {
      exact = false;
      place = placeName(url);
      point = place ? await geocodePlace(place) : undefined;
    }
  }
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) {
    throw new Error("Koordinat tidak ditemukan di link. Di Google Maps, tekan lama titik rumah lalu salin koordinatnya.");
  }
  if (!inIndonesia(point)) throw new Error("Titik lokasi berada di luar Indonesia.");
  return { lat: Math.round(point.lat * 1e6) / 1e6, lon: Math.round(point.lon * 1e6) / 1e6, exact, place };
}
