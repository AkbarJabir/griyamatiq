import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CSSProperties, ReactElement } from "react";
import { ImageResponse } from "next/og";
import { AGENCY } from "./sample";
import { photos } from "./store";
import {
  BROCHURE_LAYOUTS,
  BROCHURE_PALETTES,
  type Brochure,
  type BrochureDesign,
  type BrochureLayout,
  type BrochurePalette,
  type Listing,
  type ListingPromo,
} from "./types";

export const BROCHURE_SIZE = { width: 1080, height: 1350 };

const W = 1080;
const H = 1350;
const BAR = 86;
const INNER = 984;
const INK = "#1f2937";

// ---------- Font & gambar ----------

type Font = { name: string; data: Buffer; weight: 400 | 700 | 800; style: "normal" };
let fontsPromise: Promise<Font[]> | undefined;

function loadFonts(): Promise<Font[]> {
  const font = async (name: string, file: string, weight: Font["weight"]): Promise<Font> => ({
    name,
    data: await readFile(path.join(process.cwd(), "public", "fonts", file)),
    weight,
    style: "normal",
  });
  fontsPromise ??= Promise.all([
    ...([400, 700, 800] as const).map((weight) => font("Jakarta", `PlusJakartaSans-${weight}.ttf`, weight)),
    font("Serif", "DMSerifDisplay-400.ttf", 400),
  ]);
  return fontsPromise;
}

/** Gambar listing → data URL agar bisa digambar tanpa request HTTP. */
async function photoDataUrl(src: string): Promise<string | undefined> {
  const upload = src.match(/^\/api\/office\/photo\/([\w-]+)$/);
  if (upload) {
    const photo = photos().get(upload[1]);
    return photo ? `data:${photo.mimeType};base64,${photo.data.toString("base64")}` : undefined;
  }
  if (!/^\/listing\/[\w.-]+\.(jpe?g|png)$/i.test(src)) return undefined;
  const data = await readFile(path.join(process.cwd(), "public", src)).catch(() => undefined);
  if (!data) return undefined;
  const mime = /\.png$/i.test(src) ? "image/png" : "image/jpeg";
  return `data:${mime};base64,${data.toString("base64")}`;
}

// ---------- Angka, tanggal, warna ----------

const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

/** 800000000 → { big: "800", unit: "Juta" }, 1600000000 → { big: "1,6", unit: "Miliar" } — gaya angka besar iklan developer. */
function money(value: number): { big: string; unit: string } {
  if (value >= 1_000_000_000) return { big: number.format(value / 1_000_000_000), unit: "Miliar" };
  if (value >= 1_000_000) return { big: number.format(value / 1_000_000), unit: "Juta" };
  if (value >= 1_000) return { big: number.format(value / 1_000), unit: "Ribu" };
  return { big: number.format(value), unit: "" };
}

/** "2027-01-31" → "31 Jan 2027" */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return `${d} ${months[m - 1]} ${y}`;
}

/** Campur warna dengan hitam (amount < 0) atau putih (amount > 0). */
function shade(hex: string, amount: number): string {
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  const mix = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + target * t));
  return `#${mix.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

type Palette = { main: string; dark: string; light: string; soft: string; accent: string };

/** `accent` = warna huruf 3D di atas latar gelap/foto (emas, kecuali oranye yang memakai putih agar tetap kontras). */
const PALETTE_BASE: Record<Exclude<BrochurePalette, "logo">, { main: string; accent: string }> = {
  emas: { main: "#b07a26", accent: "#e3a52a" },
  hijau: { main: "#1f7a43", accent: "#e0b23a" },
  navy: { main: "#1e3a8a", accent: "#f2b632" },
  toska: { main: "#0e8a8c", accent: "#f6c744" },
  oranye: { main: "#d9670f", accent: "#f3f4f6" },
  marun: { main: "#8c1c2b", accent: "#e7b03b" },
};

function palette(id: BrochurePalette, brandColor?: string): Palette {
  const base = id === "logo" && brandColor ? { main: brandColor, accent: "#e3a52a" } : PALETTE_BASE[id === "logo" ? "emas" : id];
  return { ...base, dark: shade(base.main, -0.45), light: shade(base.main, 0.25), soft: shade(base.main, 0.93) };
}

const faceOf = (c: string) => `linear-gradient(180deg, ${shade(c, 0.8)} 0%, ${shade(c, 0.35)} 38%, ${c} 56%, ${shade(c, 0.5)} 100%)`;

// ---------- Pemilihan 2 desain ----------

function hash(text: string): number {
  return [...text].reduce((h, ch) => (Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0), 2166136261);
}

const same = (a: BrochureDesign, b: BrochureDesign) => a.layout === b.layout && a.palette === b.palette;

/**
 * 2 desain berbeda pola & warna untuk satu brosur. Benihnya nama proyek + versi, jadi rumah/sales lain mendapat
 * kombinasi lain. `exclude` = desain yang sudah ditolak, agar pengganti benar-benar berbeda.
 */
export function pickDesigns(listing: Listing, version: number, exclude: BrochureDesign[] = []): BrochureDesign[] {
  const layouts = BROCHURE_LAYOUTS.map((l) => l.id) as BrochureLayout[];
  const colors = BROCHURE_PALETTES.map((p) => p.id).filter((p) => p !== "logo") as BrochurePalette[];
  for (let salt = 0; salt < 20; salt++) {
    const h = hash(`${listing.title}|${listing.location}|${listing.developer ?? ""}|${version}|${salt}`);
    const l1 = layouts[h % layouts.length];
    const restL = layouts.filter((l) => l !== l1);
    const l2 = restL[(h >>> 4) % restL.length];
    const p1 = listing.brandColor ? "logo" : colors[(h >>> 8) % colors.length];
    const restP = colors.filter((p) => p !== p1);
    const p2 = restP[(h >>> 12) % restP.length];
    const pair: BrochureDesign[] = [
      { layout: l1, palette: p1 },
      { layout: l2, palette: p2 },
    ];
    if (!pair.some((d) => exclude.some((e) => same(d, e)))) return pair;
  }
  return [
    { layout: "strip", palette: "emas" },
    { layout: "panel", palette: "navy" },
  ];
}

// ---------- Ikon (Lucide, lisensi ISC) ----------

const ICONS = {
  house: [
    "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8",
    "M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  ],
  bed: ["M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8", "M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4", "M12 4v6", "M2 18h20"],
  bath: ["M10 4 8 6", "M17 19v2", "M2 12h20", "M7 19v2", "M9 5 7.621 3.621A2.121 2.121 0 0 0 4 5v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"],
  land: [
    "m12 8 6-3-6-3v10",
    "m8 11.99-5.5 3.14a1 1 0 0 0 0 1.74l8.5 4.86a2 2 0 0 0 2 0l8.5-4.86a1 1 0 0 0 0-1.74L16 12",
    "m6.49 12.85 11.02 6.3",
    "M17.51 12.85 6.5 19.15",
  ],
  file: [
    "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z",
    "M14 2v5a1 1 0 0 0 1 1h5",
    "m9 15 2 2 4-4",
  ],
  pin: ["M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0", "M12 7a3 3 0 1 0 0 6a3 3 0 1 0 0-6"],
} as const;

function Icon({ name, size, color }: { name: keyof typeof ICONS; size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

// ---------- Huruf 3D ----------

/**
 * Huruf 3D seperti iklan developer: bayangan lembut + salinan teks gelap digeser 1 px (sisi tebal) + muka bergradasi.
 * `next/og` tidak mendukung text-shadow bertumpuk, jadi ketebalan dibuat dari salinan teks.
 */
function Text3D({ text, size, face, side, depth, skew = 0 }: { text: string; size: number; face: string; side: string; depth?: number; skew?: number }) {
  const d = depth ?? Math.max(3, Math.round(size / 13));
  const base: CSSProperties = { display: "flex", position: "absolute", top: 0, left: 0, fontSize: size, fontWeight: 800, lineHeight: 1.05, whiteSpace: "nowrap" };
  return (
    <div style={{ display: "flex", position: "relative", paddingRight: d, paddingBottom: d, ...(skew ? { transform: `skewX(${skew}deg)` } : {}) }}>
      <div style={{ ...base, top: d + 5, left: d + 2, color: "rgba(0,0,0,0.35)", filter: "blur(5px)" }}>{text}</div>
      {Array.from({ length: d }, (_, i) => (
        <div key={i} style={{ ...base, top: d - i, left: d - i, color: side }}>
          {text}
        </div>
      ))}
      <div
        style={{
          display: "flex",
          fontSize: size,
          fontWeight: 800,
          lineHeight: 1.05,
          whiteSpace: "nowrap",
          backgroundImage: face,
          backgroundClip: "text",
          color: "transparent",
          WebkitTextStroke: `${size > 60 ? 2 : 1}px ${side}`,
        }}
      >
        {text}
      </div>
    </div>
  );
}

/** Bagi judul jadi 1–`maxLines` baris (baris terpanjang sependek mungkin), lalu pilih ukuran terbesar yang muat di `width`. */
function fitHeadline(text: string, width: number, maxSize: number, maxLines: number): { lines: string[]; size: number } {
  // Angka tidak dipisah dari kata sesudahnya ("1 JUTA", "4 MENIT") agar tidak terbaca "BOOKING 1 / JUTA".
  const words = text
    .split(/\s+/)
    .filter(Boolean)
    .reduce<string[]>((acc, w) => (acc.length && /^[\d.,%]+$/.test(acc[acc.length - 1]) ? [...acc.slice(0, -1), `${acc[acc.length - 1]} ${w}`] : [...acc, w]), []);
  /** Semua cara memotong kata menjadi `n` baris; jumlah kata judul kecil (≤ 10), jadi dicoba semuanya. */
  const splits = (from: number, n: number): string[][] => {
    if (n === 1) return [[words.slice(from).join(" ")]];
    const out: string[][] = [];
    for (let cut = from + 1; cut <= words.length - n + 1; cut++) {
      for (const rest of splits(cut, n - 1)) out.push([words.slice(from, cut).join(" "), ...rest]);
    }
    return out;
  };
  let best = { lines: [text], size: 0 };
  for (let n = 1; n <= Math.min(maxLines, words.length); n++) {
    const lines = splits(0, n).reduce((a, b) => (Math.max(...a.map((l) => l.length)) <= Math.max(...b.map((l) => l.length)) ? a : b));
    const longest = Math.max(...lines.map((l) => l.length));
    const size = Math.min(maxSize, Math.floor(width / (longest * 0.72)));
    if (size > best.size) best = { lines, size };
    if (size >= maxSize * 0.95) break;
  }
  return best;
}

function Headline({ text, width, maxSize, maxLines, face, side, align = "center" }: { text: string; width: number; maxSize: number; maxLines: number; face: string; side: string; align?: "center" | "flex-start" }) {
  const { lines, size } = fitHeadline(text.toUpperCase(), width - 30, maxSize, maxLines);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align, width }}>
      {lines.map((line) => (
        <Text3D key={line} text={line} size={size} face={face} side={side} skew={-8} />
      ))}
    </div>
  );
}

// ---------- Data yang dipakai semua pola ----------

type Offer = { label: string; big?: string; unit?: string; prefix?: string; strike?: string; text?: string };
type Spec = { icon: keyof typeof ICONS; value: string; label: string };

type Data = {
  listing: Listing;
  brochure: Brochure;
  p: Palette;
  photo?: string;
  logo?: string;
  floorPlan?: string;
  bossName: string;
  promo?: ListingPromo;
  /** Penawaran berurutan; `center` = penawaran utama (harga, atau penawaran terkuat bila tanpa harga) */
  offers: Offer[];
  center: number;
  specs: Spec[];
  footnote: string;
};

/**
 * Semua penawaran yang ditulis sales, tanpa ada yang dibuang. Penawaran utama = harga (atau, tanpa harga, penawaran
 * pertama menurut prioritas booking fee → DP → angsuran → promo) dan ditaruh di indeks `center`.
 */
function buildOffers(listing: Listing, monthly: number | undefined, promoText: string | undefined): { offers: Offer[]; center: number } {
  const fee = listing.bookingFee;
  const dp = listing.downPayment;
  const side: Offer[] = [
    ...(fee !== undefined ? [fee === 0 ? { label: "Booking Fee", text: "GRATIS" } : { label: "Booking Fee", ...money(fee) }] : []),
    ...(dp !== undefined ? [dp === 0 ? { label: "Uang Muka", text: "DP 0" } : { label: "DP", prefix: "Rp", ...money(dp) }] : []),
    ...(monthly ? [{ label: "Angsuran*", prefix: "Rp", ...money(monthly), unit: `${money(monthly).unit}/bln` }] : []),
    ...(promoText ? [{ label: "Promo", text: promoText }] : []),
  ];
  const price: Offer | undefined = listing.price
    ? { label: "Harga Mulai", prefix: "Rp", ...money(listing.price), strike: listing.originalPrice ? money(listing.originalPrice).big : undefined }
    : undefined;
  const main = price ?? side[0];
  const rest = price ? side : side.slice(1);
  if (!main) return { offers: [], center: 0 };
  return rest.length ? { offers: [rest[0], main, ...rest.slice(1)], center: 1 } : { offers: [main], center: 0 };
}

function prepare(listing: Listing, brochure: Brochure, design: BrochureDesign, images: Pick<Data, "photo" | "logo" | "floorPlan">, bossName: string): Data {
  const promo = listing.promo && (!listing.promo.until || listing.promo.until >= new Date().toISOString().slice(0, 10)) ? listing.promo : undefined;
  const monthly = !brochure.focus && listing.kpr && listing.monthlyInstallment ? listing.monthlyInstallment : undefined;
  const { offers, center } = buildOffers(listing, monthly, promo?.text);
  const unit = [listing.unitName && `Tipe ${listing.unitName}`, listing.unitType].filter(Boolean).join(" ");
  const specs: Spec[] = [
    ...(unit
      ? [{ icon: "house" as const, value: unit, label: listing.unitType ? "Tipe (LB/LT)" : "Tipe" }]
      : [
          ...(listing.buildingArea ? [{ icon: "house" as const, value: `${listing.buildingArea} m²`, label: "Luas bangunan" }] : []),
          ...(listing.landArea ? [{ icon: "land" as const, value: `${listing.landArea} m²`, label: "Luas tanah" }] : []),
        ]),
    ...(listing.bedrooms ? [{ icon: "bed" as const, value: String(listing.bedrooms), label: "Kamar tidur" }] : []),
    ...(listing.bathrooms ? [{ icon: "bath" as const, value: String(listing.bathrooms), label: "Kamar mandi" }] : []),
    { icon: "file", value: listing.certificate, label: "Sertifikat" },
  ];
  const showsInstallment = offers.some((o) => o.label === "Angsuran*");
  const footnote = [
    promo && `*Promo ${promo.text}: ${promo.terms || "S&K berlaku"}${promo.until ? `, s/d ${formatDate(promo.until)}` : ""}.`,
    (showsInstallment || /cicil|angsur|kpr|dp/i.test(brochure.focus ?? "")) &&
      `*Angsuran estimasi${listing.installmentYears ? ` tenor ${listing.installmentYears} th` : ""}, tergantung bank & DP.`,
  ]
    .filter(Boolean)
    .join(" ");
  return { listing, brochure, p: palette(design.palette, listing.brandColor), ...images, bossName, promo, offers, center, specs, footnote };
}

// ---------- Komponen bersama ----------

/** Logo developer; di atas latar gelap logo ditaruh di kartu putih agar tetap terbaca. */
function Brand({ d, onDark, align = "left" }: { d: Data; onDark: boolean; align?: "left" | "center" }) {
  if (d.logo) {
    return (
      <div style={{ display: "flex", padding: onDark ? "8px 16px" : 0, backgroundColor: onDark ? "#ffffff" : "transparent", borderRadius: 14 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={d.logo} alt="" width={220} height={70} style={{ objectFit: "contain", objectPosition: align }} />
      </div>
    );
  }
  return (
    <div style={{ display: "flex", fontSize: 30, fontWeight: 800, color: onDark ? "#ffffff" : d.p.dark, ...(onDark ? { padding: "6px 18px", borderRadius: 12, backgroundColor: "rgba(0,0,0,0.35)" } : {}) }}>
      {d.listing.developer ?? AGENCY.name}
    </div>
  );
}

function ProjectName({ d, color, align = "flex-end", size = 42 }: { d: Data; color: string; align?: "flex-end" | "center" | "flex-start"; size?: number }) {
  const s = d.listing.title.length > 22 ? Math.round(size * 0.8) : size;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align }}>
      <div style={{ display: "flex", fontFamily: "Serif", fontSize: s, color, letterSpacing: 2 }}>{d.listing.title}</div>
      <div style={{ display: "flex", fontSize: 18, fontWeight: 700, color, opacity: 0.75, letterSpacing: 3 }}>{d.listing.location.toUpperCase()}</div>
    </div>
  );
}

/** Angka/teks penawaran: angka memakai huruf 3D, teks panjang (promo) memakai huruf tebal biasa. */
function OfferValue({ offer, size, p, onDark = true }: { offer: Offer; size: number; p: Palette; onDark?: boolean }) {
  const face = onDark ? faceOf(p.accent) : faceOf(p.main);
  const side = onDark ? shade(p.accent, -0.6) : p.dark;
  if (offer.text) {
    return offer.text.length <= 10 ? (
      <Text3D text={offer.text} size={Math.round(size * 0.62)} face={face} side={side} />
    ) : (
      <div style={{ display: "flex", textAlign: "center", justifyContent: "center", fontSize: Math.round(size * (offer.text.length > 18 ? 0.3 : 0.36)), fontWeight: 800, lineHeight: 1.1, color: onDark ? "#ffffff" : p.dark }}>
        {offer.text}
      </div>
    );
  }
  const small = Math.max(20, Math.round(size * 0.24));
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      {offer.prefix && <div style={{ display: "flex", alignSelf: "flex-start", fontSize: small, fontWeight: 800, color: onDark ? "#ffffff" : p.dark, marginTop: size * 0.12, marginRight: 4 }}>{offer.prefix}</div>}
      <Text3D text={offer.big ?? ""} size={size} face={face} side={side} />
      <div style={{ display: "flex", flexDirection: "column", marginLeft: 6 }}>
        {offer.strike && <div style={{ display: "flex", fontSize: small, fontWeight: 800, color: onDark ? "#fecaca" : "#b91c1c", textDecoration: "line-through" }}>{offer.strike}</div>}
        {offer.unit && <div style={{ display: "flex", fontSize: Math.round(small * 1.1), fontWeight: 800, color: onDark ? "#ffffff" : p.dark }}>{offer.unit}</div>}
      </div>
    </div>
  );
}

function Pill({ text, p }: { text: string; p: Palette }) {
  return (
    <div style={{ display: "flex", fontSize: 21, fontWeight: 800, color: "#ffffff", padding: "2px 16px", borderRadius: 999, border: `2px solid ${shade(p.accent, 0.3)}`, backgroundColor: "rgba(0,0,0,0.15)" }}>{text}</div>
  );
}

function OfferBox({ offer, width, height, main, p, size }: { offer: Offer; width: number; height: number; main: boolean; p: Palette; size?: number }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        width,
        height,
        padding: "0 12px",
        borderRadius: main ? 26 : 22,
        border: `${main ? 4 : 3}px solid ${shade(p.accent, 0.2)}`,
        backgroundImage: `linear-gradient(180deg, ${main ? p.light : p.main} 0%, ${p.dark} 100%)`,
        boxShadow: "0 14px 30px rgba(0,0,0,0.35)",
        marginLeft: -2,
        marginRight: -2,
      }}
    >
      <Pill text={offer.label} p={p} />
      <div style={{ display: "flex", marginTop: 6 }}>
        <OfferValue offer={offer} size={size ?? (main ? 104 : 64)} p={p} />
      </div>
    </div>
  );
}

function SpecRow({ d, color, text, width = INNER, wrap = false }: { d: Data; color: string; text: string; width?: number; wrap?: boolean }) {
  return (
    <div style={{ display: "flex", flexWrap: wrap ? "wrap" : "nowrap", justifyContent: "center", width }}>
      {d.specs.map((s, i) => (
        <div
          key={s.label}
          style={{
            display: "flex",
            alignItems: "center",
            padding: wrap ? "6px 14px" : "0 16px",
            borderLeft: i === 0 || wrap ? "none" : `2px solid ${text === "#ffffff" ? "rgba(255,255,255,0.25)" : "#e5e7eb"}`,
          }}
        >
          <Icon name={s.icon} size={34} color={color} />
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 8 }}>
            <div style={{ display: "flex", fontSize: 26, fontWeight: 800, color: text }}>{s.value}</div>
            <div style={{ display: "flex", fontSize: 14, color: text, opacity: 0.7 }}>{s.label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Nearby({ d, direction = "row", max = 3 }: { d: Data; direction?: "row" | "column"; max?: number }) {
  const list = (d.listing.nearby ?? []).slice(0, max);
  if (list.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: direction, flexWrap: direction === "row" ? "wrap" : "nowrap", alignItems: direction === "column" ? "flex-start" : "center" }}>
      {list.map((n) => (
        <div key={n.place} style={{ display: "flex", alignItems: "center", backgroundColor: "#ffffff", padding: "8px 16px 8px 12px", borderRadius: 14, boxShadow: "0 6px 16px rgba(0,0,0,0.25)", margin: "0 10px 10px 0" }}>
          <Icon name="pin" size={24} color={d.p.dark} />
          <div style={{ display: "flex", fontSize: n.place.length > 16 ? 20 : 24, fontWeight: 800, color: INK, marginLeft: 8 }}>{n.place}</div>
          <div style={{ display: "flex", fontSize: 18, fontWeight: 800, color: "#ffffff", backgroundColor: d.p.main, padding: "2px 10px", borderRadius: 999, marginLeft: 10 }}>{`± ${n.minutes} mnt`}</div>
        </div>
      ))}
    </div>
  );
}

function FloorPlan({ d, width, height }: { d: Data; width: number; height: number }) {
  if (!d.floorPlan) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: 8, backgroundColor: "#ffffff", borderRadius: 16, border: `3px solid ${d.p.light}`, boxShadow: "0 10px 26px rgba(0,0,0,0.3)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={d.floorPlan} alt="" width={width} height={height} style={{ objectFit: "contain" }} />
      <div style={{ display: "flex", fontSize: 16, fontWeight: 800, color: d.p.dark, letterSpacing: 3, marginTop: 2 }}>DENAH</div>
    </div>
  );
}

function Footnote({ d, color, width = INNER, align = "center" }: { d: Data; color: string; width?: number; align?: "center" | "left" }) {
  if (!d.footnote) return null;
  return <div style={{ display: "flex", width, justifyContent: align === "center" ? "center" : "flex-start", textAlign: align, fontSize: 15, color }}>{d.footnote}</div>;
}

function Focus({ d }: { d: Data }) {
  if (!d.brochure.focus) return null;
  return (
    <div style={{ display: "flex", fontSize: 30, fontWeight: 800, color: "#ffffff", backgroundColor: d.p.dark, padding: "8px 22px", borderRadius: 14, boxShadow: "0 8px 20px rgba(0,0,0,0.3)" }}>{d.brochure.focus}</div>
  );
}

/** "081234567890" → "0812-3456-7890" agar mudah dibaca. */
function phoneLabel(phone?: string): string | undefined {
  if (!phone) return undefined;
  const local = phone.replace(/^\+?62/, "0");
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, "$1-$2-$3");
}

function ContactBar({ d }: { d: Data }) {
  return (
    <div style={{ width: W, height: BAR, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", backgroundImage: `linear-gradient(90deg, ${d.p.dark} 0%, ${d.p.main} 50%, ${d.p.dark} 100%)`, color: "#ffffff" }}>
      <div style={{ display: "flex", fontSize: 26, fontWeight: 700, marginRight: 18 }}>{`Info & survei: ${d.listing.contactName ?? d.bossName}`}</div>
      <div style={{ display: "flex", fontSize: 22, fontWeight: 800, backgroundColor: "#22c55e", padding: "4px 12px", borderRadius: 10, marginRight: 12 }}>WA</div>
      <div style={{ display: "flex", fontSize: 38, fontWeight: 800, letterSpacing: 1 }}>{phoneLabel(d.listing.contactPhone) ?? AGENCY.whatsapp}</div>
    </div>
  );
}

const abs = (style: CSSProperties): CSSProperties => ({ position: "absolute", display: "flex", ...style });

/**
 * Foto yang mengisi sisa ruang (`flex: 1`). Bagian lain yang datanya kosong tidak memakan tempat, jadi foto membesar
 * dan brosur tidak menyisakan area kosong. `children` ditumpuk di atas foto (denah, tempat terdekat, lencana).
 */
function PhotoFill({ d, children, style }: { d: Data; children?: ReactElement | (ReactElement | null | false)[] | null; style?: CSSProperties }) {
  return (
    <div style={{ display: "flex", position: "relative", flex: 1, overflow: "hidden", backgroundColor: "#cbd5e1", ...style }}>
      {d.photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.photo} alt="" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      )}
      {children}
    </div>
  );
}

/** Data sedikit (tanpa tempat terdekat, denah, dan ≤ 1 penawaran) → judul dibuat lebih besar agar brosur tetap padat. */
const sparse = (d: Data) => !d.listing.nearby?.length && !d.floorPlan && d.offers.length <= 1;

// ---------- Pola B: penawaran di atas ----------

/** Logo + nama proyek → judul 3D → strip penawaran → foto (denah & tempat terdekat di atasnya) → spesifikasi. */
function Strip(d: Data) {
  const { p, offers, center } = d;
  const four = offers.length >= 4;
  const sideWidth = four ? 230 : offers.length === 3 ? 290 : offers.length === 2 ? 470 : 0;
  const mainWidth = four ? 300 : offers.length === 3 ? 412 : offers.length === 2 ? 500 : 620;
  return (
    <div style={{ width: W, height: H, display: "flex", flexDirection: "column", fontFamily: "Jakarta", backgroundColor: "#ffffff" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "32px 48px 0", height: 112 }}>
        <Brand d={d} onDark={false} />
        <ProjectName d={d} color={p.dark} />
      </div>
      <div style={{ display: "flex", justifyContent: "center", padding: "14px 48px 0" }}>
        <Headline text={d.brochure.headline} width={INNER} maxSize={sparse(d) ? 96 : 76} maxLines={2} face={faceOf(p.main)} side={p.dark} />
      </div>
      {offers.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "16px 48px 0" }}>
          {offers.map((o, i) => (
            <OfferBox key={o.label} offer={o} width={i === center ? mainWidth : sideWidth} height={i === center ? 178 : 146} main={i === center} p={p} size={four ? (i === center ? 88 : 56) : undefined} />
          ))}
        </div>
      )}
      {d.brochure.focus && (
        <div style={{ display: "flex", justifyContent: "center", paddingTop: 16 }}>
          <Focus d={d} />
        </div>
      )}
      <PhotoFill d={d} style={{ marginTop: 22 }}>
        <div style={abs({ top: 0, left: 0, width: W, height: 160, backgroundImage: "linear-gradient(180deg, #ffffff 0%, rgba(255,255,255,0) 100%)" })} />
        {d.floorPlan ? (
          <div style={abs({ bottom: 56, left: 40 })}>
            <FloorPlan d={d} width={240} height={220} />
          </div>
        ) : null}
        <div style={abs({ bottom: 46, right: 30, width: 560, justifyContent: "flex-end" })}>
          <Nearby d={d} direction="column" />
        </div>
        <div style={abs({ bottom: -190, left: -240, width: 1560, height: 260, borderRadius: "50%", backgroundImage: `linear-gradient(90deg, ${p.dark} 0%, ${p.light} 50%, ${p.dark} 100%)` })} />
        <div style={abs({ bottom: -210, left: -240, width: 1560, height: 260, borderRadius: "50%", backgroundColor: "#ffffff" })} />
      </PhotoFill>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "6px 48px 14px" }}>
        <SpecRow d={d} color={p.dark} text={INK} />
        {d.footnote && (
          <div style={{ display: "flex", marginTop: 10 }}>
            <Footnote d={d} color="#6b7280" />
          </div>
        )}
      </div>
      <ContactBar d={d} />
    </div>
  );
}

// ---------- Pola A: judul – foto – panel ----------

/** Blok warna berisi nama proyek & judul 3D → foto dengan lencana bulat penawaran utama → penawaran lain & spesifikasi. */
function Panel(d: Data) {
  const { p, offers, center } = d;
  const main = offers[center];
  const others = offers.filter((_, i) => i !== center);
  return (
    <div style={{ width: W, height: H, display: "flex", flexDirection: "column", fontFamily: "Jakarta", backgroundColor: p.soft }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "28px 48px 26px", backgroundImage: `linear-gradient(160deg, ${p.light} 0%, ${p.main} 45%, ${p.dark} 100%)` }}>
        <Brand d={d} onDark align="center" />
        <div style={{ display: "flex", marginTop: 14 }}>
          <ProjectName d={d} color="#ffffff" align="center" size={46} />
        </div>
        <div style={{ display: "flex", marginTop: 14 }}>
          <Headline text={d.brochure.headline} width={INNER} maxSize={sparse(d) ? 92 : 72} maxLines={2} face={faceOf(p.accent)} side={shade(p.accent, -0.6)} />
        </div>
      </div>
      <PhotoFill d={d} style={{ borderTop: `6px solid ${p.accent}`, borderBottom: `6px solid ${p.accent}` }}>
        <div style={abs({ top: 24, left: 40 })}>
          <Focus d={d} />
        </div>
        {d.floorPlan ? (
          <div style={abs({ top: 24, right: 40 })}>
            <FloorPlan d={d} width={200} height={190} />
          </div>
        ) : null}
        <div style={abs({ bottom: 24, left: 40, width: 600 })}>
          <Nearby d={d} max={2} />
        </div>
        {main ? (
          <div
            style={abs({
              bottom: 24,
              right: 36,
              width: 320,
              height: 320,
              borderRadius: "50%",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              backgroundImage: `linear-gradient(180deg, ${p.light} 0%, ${p.dark} 100%)`,
              border: `8px solid ${p.accent}`,
              boxShadow: "0 16px 40px rgba(0,0,0,0.4)",
            })}
          >
            <Pill text={main.label} p={p} />
            <div style={{ display: "flex", marginTop: 4 }}>
              <OfferValue offer={main} size={main.text ? 110 : 92} p={p} />
            </div>
          </div>
        ) : null}
      </PhotoFill>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "22px 48px 16px" }}>
        {others.length > 0 && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 18 }}>
            {others.map((o) => (
              <div
                key={o.label}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: others.length >= 3 ? 300 : 420, height: 130, margin: "0 8px", borderRadius: 20, backgroundImage: `linear-gradient(180deg, ${p.main} 0%, ${p.dark} 100%)`, border: `3px solid ${shade(p.accent, 0.2)}` }}
              >
                <Pill text={o.label} p={p} />
                <div style={{ display: "flex", marginTop: 4 }}>
                  <OfferValue offer={o} size={others.length >= 3 ? 52 : 62} p={p} />
                </div>
              </div>
            ))}
          </div>
        )}
        <SpecRow d={d} color={p.dark} text={INK} />
        {d.footnote && (
          <div style={{ display: "flex", marginTop: 10 }}>
            <Footnote d={d} color="#6b7280" />
          </div>
        )}
      </div>
      <ContactBar d={d} />
    </div>
  );
}

// ---------- Pola C: belah dua ----------

/** Foto tegak di kiri, kolom warna miring di kanan; isi kolom ditaruh di tengah agar tidak ada sisa kosong di bawah. */
function Belah(d: Data) {
  const { p, offers, center } = d;
  const main = offers[center];
  const others = offers.filter((_, i) => i !== center);
  const SPLIT = 560;
  const COLX = SPLIT + 84;
  const COL = W - COLX - 36;
  const BODY = H - BAR;
  const skewed = (left: number, color: string): CSSProperties => ({ top: -20, left, width: 800, height: BODY + 40, transform: "skewX(-5deg)", backgroundImage: color });
  return (
    <div style={{ width: W, height: H, display: "flex", flexDirection: "column", fontFamily: "Jakarta", backgroundColor: p.dark }}>
      <div style={{ display: "flex", position: "relative", height: BODY }}>
        <div style={{ display: "flex", flexDirection: "column", width: SPLIT + 120, height: BODY }}>
          <PhotoFill d={d}>
            <div style={abs({ top: 34, left: 34 })}>
              <Brand d={d} onDark />
            </div>
            {d.floorPlan ? (
              <div style={abs({ top: 150, left: 34 })}>
                <FloorPlan d={d} width={190} height={180} />
              </div>
            ) : null}
          </PhotoFill>
          <div style={{ display: "flex", alignItems: "center", width: SPLIT, padding: "16px 0", backgroundColor: "#ffffff" }}>
            <SpecRow d={d} color={p.dark} text={INK} width={SPLIT} wrap />
          </div>
        </div>
        <div style={abs(skewed(SPLIT, `linear-gradient(180deg, ${p.accent} 0%, ${shade(p.accent, -0.2)} 100%)`))} />
        <div style={abs(skewed(SPLIT + 14, `linear-gradient(180deg, ${p.main} 0%, ${p.dark} 100%)`))} />

        <div style={abs({ top: 0, left: COLX, width: COL, height: BODY, flexDirection: "column", justifyContent: "space-between", padding: "40px 0 32px" })}>
          <ProjectName d={d} color="#ffffff" align="flex-start" size={40} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <Headline text={d.brochure.headline} width={COL + 30} maxSize={sparse(d) ? 96 : 72} maxLines={sparse(d) ? 4 : 3} face={faceOf(p.accent)} side={shade(p.accent, -0.6)} align="flex-start" />
            {main && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", marginTop: 28 }}>
                <Pill text={main.label} p={p} />
                <div style={{ display: "flex", marginTop: 6 }}>
                  <OfferValue offer={main} size={(main.text ? 120 : 130) * (sparse(d) ? 1.35 : 1)} p={p} />
                </div>
              </div>
            )}
            {others.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", marginTop: 20 }}>
                {others.map((o) => (
                  <div key={o.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: COL, padding: "10px 18px", marginBottom: 12, borderRadius: 16, backgroundColor: "#ffffff" }}>
                    <div style={{ display: "flex", fontSize: 22, fontWeight: 800, color: p.dark }}>{o.label}</div>
                    <OfferValue offer={o} size={50} p={p} onDark={false} />
                  </div>
                ))}
              </div>
            )}
            {d.listing.nearby?.length ? (
              <div style={{ display: "flex", marginTop: 10 }}>
                <Nearby d={d} direction="column" />
              </div>
            ) : null}
            {d.brochure.focus && (
              <div style={{ display: "flex", marginTop: 10 }}>
                <Focus d={d} />
              </div>
            )}
          </div>
          {d.footnote ? <Footnote d={d} color="rgba(255,255,255,0.8)" width={COL} align="left" /> : <div style={{ display: "flex" }} />}
        </div>
      </div>
      <ContactBar d={d} />
    </div>
  );
}

// ---------- Pola D: foto penuh ----------

/** Foto memenuhi brosur; blok atas (judul) dan blok bawah (penawaran, spesifikasi) menempel ke tepi, foto di antaranya. */
function Penuh(d: Data) {
  const { p, offers, center } = d;
  const main = offers[center];
  const others = offers.filter((_, i) => i !== center);
  return (
    <div style={{ width: W, height: H, display: "flex", flexDirection: "column", fontFamily: "Jakarta", backgroundColor: "#111827" }}>
      <PhotoFill d={d}>
        <div style={abs({ top: 0, left: 0, width: W, height: 560, backgroundImage: `linear-gradient(180deg, ${shade(p.dark, -0.3)}ee 0%, ${shade(p.dark, -0.3)}88 55%, rgba(0,0,0,0) 100%)` })} />
        <div style={abs({ bottom: 0, left: 0, width: W, height: 700, backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0) 0%, ${shade(p.dark, -0.5)}d9 40%, ${shade(p.dark, -0.6)}f5 100%)` })} />
        <div style={abs({ top: 0, left: 0, width: W, height: H - BAR, flexDirection: "column", justifyContent: "space-between", padding: "34px 48px 26px" })}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 80 }}>
              <Brand d={d} onDark />
              <ProjectName d={d} color="#ffffff" />
            </div>
            <div style={{ display: "flex", justifyContent: "center", marginTop: 30 }}>
              <Headline text={d.brochure.headline} width={INNER} maxSize={sparse(d) ? 100 : 84} maxLines={2} face={faceOf(p.accent)} side={shade(p.accent, -0.6)} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 16 }}>
              {d.brochure.focus ? <Focus d={d} /> : <div style={{ display: "flex" }} />}
              {d.floorPlan ? <FloorPlan d={d} width={200} height={190} /> : null}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
              {main ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                  <Pill text={main.label} p={p} />
                  <div style={{ display: "flex", marginTop: 4 }}>
                    <OfferValue offer={main} size={main.text ? 130 : 160} p={p} />
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex" }} />
              )}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                {others.map((o) => (
                  <div
                    key={o.label}
                    style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 290, padding: "10px 0", marginTop: 12, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.12)", border: `2px solid ${shade(p.accent, 0.2)}` }}
                  >
                    <Pill text={o.label} p={p} />
                    <div style={{ display: "flex", marginTop: 4 }}>
                      <OfferValue offer={o} size={56} p={p} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {d.listing.nearby?.length ? (
              <div style={{ display: "flex", marginTop: 18 }}>
                <Nearby d={d} />
              </div>
            ) : null}
            <div style={{ display: "flex", marginTop: 18 }}>
              <SpecRow d={d} color={p.accent} text="#ffffff" />
            </div>
            {d.footnote && (
              <div style={{ display: "flex", marginTop: 12 }}>
                <Footnote d={d} color="rgba(255,255,255,0.75)" />
              </div>
            )}
          </div>
        </div>
      </PhotoFill>
      <ContactBar d={d} />
    </div>
  );
}

const LAYOUTS: Record<BrochureLayout, (d: Data) => ReactElement> = { strip: Strip, panel: Panel, belah: Belah, penuh: Penuh };

/** Gambar satu pilihan desain brosur. `option` kosong = desain yang dipilih sales. */
export async function renderBrochure(listing: Listing, brochure: Brochure, bossName: string, option?: number): Promise<ImageResponse> {
  const [fonts, photo, logo, floorPlan] = await Promise.all([
    loadFonts(),
    photoDataUrl(listing.photos[0]),
    listing.logo ? photoDataUrl(listing.logo) : undefined,
    listing.floorPlan ? photoDataUrl(listing.floorPlan) : undefined,
  ]);
  // Brosur lama (sebelum ada pilihan desain) belum punya `options`.
  const options = brochure.options?.length ? brochure.options : [{ layout: "strip", palette: "emas" } as BrochureDesign];
  const design = options[option ?? brochure.chosen ?? 0] ?? options[0];
  const Layout = LAYOUTS[design.layout] ?? Strip;
  return new ImageResponse(Layout(prepare(listing, brochure, design, { photo, logo, floorPlan }, bossName)), { ...BROCHURE_SIZE, fonts });
}
