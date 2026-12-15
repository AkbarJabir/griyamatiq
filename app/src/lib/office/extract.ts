import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { generateJson, type AiImage } from "@/lib/ai";
import { samplePhotos } from "./sample";
import { IMAGE_KINDS, type ImageKind, type ListingDraft, type NearbyPlace } from "./types";

export const MAX_IMAGES = 8;
export const MAX_IMAGE_CHARS = 8_000_000;
export const MAX_INFO_CHARS = 3000;

/** Gambar dari form (data URL unggahan atau path foto contoh) → format lampiran AI. */
export async function toAiImage(src: string): Promise<AiImage> {
  const upload = src.match(/^data:(image\/(?:jpeg|png));base64,(.+)$/);
  if (upload) return { mimeType: upload[1], data: upload[2] };
  if (samplePhotos.includes(src)) {
    const data = await readFile(path.join(process.cwd(), "public", src));
    return { mimeType: "image/jpeg", data: data.toString("base64") };
  }
  throw new Error("Format gambar tidak didukung (pakai JPG atau PNG).");
}

type RawDraft = Record<string, unknown> & {
  promo?: Record<string, unknown> | null;
  nearby?: unknown;
  images?: unknown;
};

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
};
const count = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n < 100 ? n : undefined;
};
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined);
const color = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined);

/**
 * "Luas tanah 6x10" → 60 m². Dihitung dengan kode, bukan AI, karena AI sering melewatkan format ukuran P x L.
 */
function areaFrom(info: string, label: RegExp): number | undefined {
  const num = "(\\d+(?:[.,]\\d+)?)";
  const m = info.match(new RegExp(`${label.source}[^\\n,.;]*?${num}\\s*[x×]\\s*${num}`, "i"));
  if (!m) return undefined;
  const area = Number(m[1].replace(",", ".")) * Number(m[2].replace(",", "."));
  return Number.isFinite(area) && area > 0 ? Math.round(area) : undefined;
}

/**
 * Angka penawaran hanya diterima bila kata kuncinya ada di teks sales. AI pernah mengisi "DP 0" padahal DP tidak
 * disebut sama sekali; di brosur itu jadi klaim palsu.
 */
const MENTIONED: Record<"downPayment" | "bookingFee" | "originalPrice" | "monthlyInstallment", RegExp> = {
  downPayment: /\bdp\b|uang muka/i,
  bookingFee: /booking|\butj\b|tanda jadi/i,
  originalPrice: /normal|coret|sebelum|diskon|potongan|hemat/i,
  monthlyInstallment: /cicil|angsur/i,
};

/**
 * Sales cukup menempel info perumahan apa adanya; AI memilah jadi data listing dan menebak jenis tiap gambar.
 * Hasilnya WAJIB dicek sales di form sebelum dipakai, karena AI bisa salah membaca angka.
 */
export async function readListingInfo(info: string, images: AiImage[]): Promise<ListingDraft> {
  const kinds = IMAGE_KINDS.map((k) => `"${k.id}" (${k.label})`).join(", ");
  const raw = await generateJson<RawDraft>({
    system:
      "Kamu membaca info perumahan (rumah baru dari developer) yang ditempel sales properti Indonesia, lalu " +
      "memindahkannya ke JSON. Salin hanya yang TERTULIS di teks atau TERBACA jelas di gambar. Yang tidak disebut " +
      "isi null. DILARANG menebak angka, tanggal, atau syarat promo.",
    prompt: [
      "Info dari sales:",
      info,
      "",
      `Ada ${images.length} gambar terlampir (foto-1, foto-2, dst).`,
      "Buat JSON:",
      "{",
      ' "title": "nama perumahan/proyek",',
      ' "developer": "nama developer",',
      ' "location": "daerah/kota",',
      ' "unitType": "tipe unit, mis. \\"45/90\\"",',
      ' "price": harga (mulai) dalam rupiah, angka penuh (\\"800 jutaan\\" = 800000000),',
      ' "originalPrice": harga normal sebelum diskon dalam rupiah,',
      ' "downPayment": DP dalam rupiah (\\"DP 0\\" = 0); null bila hanya persen atau TIDAK disebut sama sekali,',
      ' "monthlyInstallment": contoh/estimasi cicilan/angsuran per bulan dalam rupiah. Bila ada beberapa tenor, pilih yang PALING KECIL per bulannya (\\"1,8 juta-an (20th)\\" = 1800000),',
      ' "installmentYears": tenor (tahun) untuk monthlyInstallment di atas, mis. 20; null bila tidak disebut,',
      ' "kpr": true bila disebut bisa KPR, atau ada angsuran/cicilan bulanan,',
      ' "unitName": "nama tipe dari developer tanpa ukuran, mis. \\"Cendana\\" dari \\"Tipe Cendana 36/60\\"",',
      ' "tagline": "kalimat jualan yang DITULIS SALES apa adanya (tanpa emoji), mis. \\"Lebih luas, lebih nyaman, tetap ringan di kantong\\"; null bila tidak ada",',
      ' "contactName": "nama sales/kontak yang ditulis", "contactPhone": "nomor HP/WA kontak yang ditulis, mis. \\"081234567890\\"",',
      ' "bookingFee": booking fee / UTJ / uang tanda jadi dalam rupiah,',
      ' "buildingArea": luas bangunan m² (tipe 45/90 → 45),',
      ' "landArea": luas tanah m² (tipe 45/90 → 90),',
      ' "bedrooms": jumlah kamar tidur, "bathrooms": jumlah kamar mandi,',
      ' "certificate": "SHM" / "HGB" / dll,',
      ' "promo": {"text": "promo singkat ≤ 40 karakter", "terms": "syarat promo", "until": "YYYY-MM-DD"} atau null,',
      ' "nearby": [{"place": "nama tempat ≤ 24 karakter", "minutes": menit tempuh}] maks 3, hanya yang menyebut menit,',
      ' "notes": "info lain yang berguna untuk iklan (fasilitas, akses, lingkungan), ≤ 400 karakter",',
      ` "images": [jenis tiap gambar sesuai urutan, pilih dari ${kinds}],`,
      ' "brandColor": "#rrggbb warna utama logo developer bila ada gambar logo, selain itu null"',
      "}",
    ].join("\n"),
    images: images.length > 0 ? images : undefined,
  });

  const promo = raw.promo && typeof raw.promo === "object" ? raw.promo : undefined;
  const nearby: NearbyPlace[] = (Array.isArray(raw.nearby) ? raw.nearby : [])
    .map((n: Record<string, unknown>) => ({ place: text(n?.place, 24) ?? "", minutes: count(n?.minutes) ?? 0 }))
    .filter((n) => n.place && n.minutes > 0)
    .slice(0, 3);
  const validKinds = IMAGE_KINDS.map((k) => k.id) as string[];
  const imageKinds = images.map((_, i) => {
    const kind = Array.isArray(raw.images) ? raw.images[i] : undefined;
    return (validKinds.includes(String(kind)) ? kind : "foto") as ImageKind;
  });

  const said = (key: keyof typeof MENTIONED, v: unknown) => (MENTIONED[key].test(info) ? money(v) : undefined);
  const monthlyInstallment = said("monthlyInstallment", raw.monthlyInstallment) || undefined;
  // Nomor HP dibaca langsung dari teks (lebih pasti daripada AI); AI hanya dipakai bila pola tidak ketemu.
  const phone = info.match(/(?:\+?62|0)8[\d\s.-]{7,14}\d/)?.[0].replace(/[\s.-]/g, "") ?? text(raw.contactPhone, 20);

  return {
    title: text(raw.title, 80),
    developer: text(raw.developer, 60),
    location: text(raw.location, 80),
    unitType: text(raw.unitType, 20),
    unitName: text(raw.unitName, 30),
    tagline: text(raw.tagline, 90),
    contactName: text(raw.contactName, 40),
    contactPhone: phone && /^(\+?62|0)8\d{7,13}$/.test(phone) ? phone : undefined,
    price: money(raw.price) || undefined,
    originalPrice: said("originalPrice", raw.originalPrice) || undefined,
    bookingFee: said("bookingFee", raw.bookingFee),
    downPayment: said("downPayment", raw.downPayment),
    monthlyInstallment,
    installmentYears: monthlyInstallment ? count(raw.installmentYears) || undefined : undefined,
    kpr: raw.kpr === true || Boolean(monthlyInstallment),
    buildingArea: areaFrom(info, /luas\s+bangunan/i) ?? money(raw.buildingArea),
    landArea: areaFrom(info, /luas\s+tanah/i) ?? money(raw.landArea),
    bedrooms: count(raw.bedrooms),
    bathrooms: count(raw.bathrooms),
    certificate: text(raw.certificate, 20),
    promo: promo && text(promo.text, 40) ? { text: text(promo.text, 40), terms: text(promo.terms, 120), until: date(promo.until) } : undefined,
    nearby,
    notes: text(raw.notes, 500),
    brandColor: imageKinds.includes("logo") ? color(raw.brandColor) : undefined,
    imageKinds,
  };
}
