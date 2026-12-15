import { connection } from "next/server";
import { bossMessage, chooseBrochureDesign, createReport, decide, liveBuyerMessage, resetOffice, reviseBrochure, skipDays, submitListing } from "@/lib/office/engine";
import { getState } from "@/lib/office/store";
import { MAX_IMAGE_CHARS, MAX_IMAGES } from "@/lib/office/extract";
import { inIndonesia } from "@/lib/office/maps-link";
import { IMAGE_KINDS, type ImageKind, type ListingImage, type ListingInput, type ListingPromo } from "@/lib/office/types";

export async function GET() {
  await connection();
  return Response.json(getState());
}

type Action =
  | { type: "listing"; listing: ListingInput }
  | { type: "decide"; approvalId: string; approved: boolean; feedback?: string }
  | { type: "design"; option: number }
  | { type: "revise"; text: string }
  | { type: "buyer"; leadId?: string; name?: string; text: string }
  | { type: "boss"; leadId: string; text: string }
  | { type: "skip"; days: number }
  | { type: "report" }
  | { type: "reset" };


/** Syarat & batas waktu promo opsional (brosur menulis "S&K berlaku" bila syarat kosong); tanpa teks promo = tidak ada promo. */
function parsePromo(raw: Partial<ListingPromo> | undefined): ListingPromo | undefined {
  const text = String(raw?.text ?? "").trim().slice(0, 40);
  if (!text) return undefined;
  const terms = String(raw?.terms ?? "").trim().slice(0, 120);
  const until = String(raw?.until ?? "").trim();
  if (until) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(Date.parse(until))) throw new Error("Tanggal promo tidak valid.");
    if (until < new Date().toISOString().slice(0, 10)) throw new Error("Batas waktu promo sudah lewat.");
  }
  return { text, ...(terms && { terms }), ...(until && { until }) };
}

function parseImages(raw: unknown): ListingImage[] {
  const kinds = IMAGE_KINDS.map((k) => k.id) as string[];
  const images = (Array.isArray(raw) ? raw : []).map((img: Partial<ListingImage>) => ({
    src: String(img?.src ?? ""),
    kind: (kinds.includes(String(img?.kind)) ? img.kind : "foto") as ImageKind,
  }));
  if (images.length > MAX_IMAGES) throw new Error(`Maksimal ${MAX_IMAGES} gambar.`);
  if (images.some((img) => img.src.length > MAX_IMAGE_CHARS)) throw new Error("Ada gambar yang terlalu besar.");
  if (!images.some((img) => img.kind === "foto")) throw new Error("Minimal 1 gambar harus berjenis Foto rumah.");
  if (images.filter((img) => img.kind === "logo").length > 1) throw new Error("Logo developer cukup 1 gambar.");
  if (images.filter((img) => img.kind === "denah").length > 1) throw new Error("Denah cukup 1 gambar.");
  return images;
}

function parseListing(raw: Partial<ListingInput>): ListingInput {
  const num = (v: unknown, min = 0) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < min) throw new Error("Angka listing tidak valid.");
    return n;
  };
  const optional = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : num(v));
  const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const title = text(raw.title, 80);
  const location = text(raw.location, 80);
  if (!title || !location) throw new Error("Nama perumahan dan lokasi wajib diisi.");
  const lat = Number(raw.geo?.lat);
  const lon = Number(raw.geo?.lon);
  const geo = Number.isFinite(lat) && Number.isFinite(lon) && inIndonesia({ lat, lon }) ? { lat, lon } : undefined;
  const clipIds = (Array.isArray(raw.clipIds) ? raw.clipIds : [])
    .map(String)
    .filter((id) => /^[0-9a-f-]{36}$/.test(id));
  const price = optional(raw.price) || undefined;
  const originalPrice = optional(raw.originalPrice);
  const nearby = (Array.isArray(raw.nearby) ? raw.nearby : [])
    .map((n) => ({ place: text(n?.place, 24), minutes: Math.round(Number(n?.minutes)) }))
    .filter((n) => n.place && Number.isFinite(n.minutes) && n.minutes > 0 && n.minutes < 600)
    .slice(0, 3);
  return {
    title,
    location,
    price,
    landArea: optional(raw.landArea) ?? 0,
    buildingArea: optional(raw.buildingArea) ?? 0,
    bedrooms: optional(raw.bedrooms) ?? 0,
    bathrooms: optional(raw.bathrooms) ?? 0,
    certificate: text(raw.certificate, 20) || "SHM",
    kpr: Boolean(raw.kpr),
    monthlyInstallment: raw.monthlyInstallment ? num(raw.monthlyInstallment) : undefined,
    installmentYears: raw.monthlyInstallment && Number(raw.installmentYears) > 0 && Number(raw.installmentYears) <= 40 ? Math.round(Number(raw.installmentYears)) : undefined,
    unitName: text(raw.unitName, 30) || undefined,
    tagline: text(raw.tagline, 90) || undefined,
    contactName: text(raw.contactName, 40) || undefined,
    contactPhone: /^(\+?62|0)8\d{7,13}$/.test(String(raw.contactPhone ?? "").replace(/[\s.-]/g, "")) ? String(raw.contactPhone).replace(/[\s.-]/g, "") : undefined,
    promo: parsePromo(raw.promo),
    developer: text(raw.developer, 60) || undefined,
    unitType: text(raw.unitType, 20) || undefined,
    // Harga coret hanya masuk akal bila lebih tinggi dari harga sekarang.
    originalPrice: originalPrice && price && originalPrice > price ? originalPrice : undefined,
    bookingFee: optional(raw.bookingFee),
    downPayment: optional(raw.downPayment),
    nearby: nearby.length > 0 ? nearby : undefined,
    brandColor: /^#[0-9a-f]{6}$/i.test(String(raw.brandColor ?? "")) ? String(raw.brandColor).toLowerCase() : undefined,
    notes: text(raw.notes, 500),
    salesText: text(raw.salesText, 3000) || undefined,
    images: parseImages(raw.images),
    mapsUrl: text(raw.mapsUrl, 2000) || undefined,
    geo,
    clipIds,
  };
}

export async function POST(request: Request) {
  try {
    const action = (await request.json()) as Action;
    switch (action.type) {
      case "listing":
        await submitListing(parseListing(action.listing ?? {}));
        return Response.json({ ok: true });
      case "decide": {
        const feedback = typeof action.feedback === "string" ? action.feedback.trim().slice(0, 300) || undefined : undefined;
        decide(String(action.approvalId), Boolean(action.approved), feedback);
        return Response.json({ ok: true });
      }
      case "design":
        chooseBrochureDesign(Math.trunc(Number(action.option)));
        return Response.json({ ok: true });
      case "revise": {
        const text = String(action.text ?? "").trim().slice(0, 300);
        if (!text) throw new Error("Revisi kosong.");
        reviseBrochure(text);
        return Response.json({ ok: true });
      }
      case "buyer": {
        const text = String(action.text ?? "").trim().slice(0, 500);
        if (!text) throw new Error("Pesan kosong.");
        const leadId = liveBuyerMessage({ leadId: action.leadId, name: action.name?.slice(0, 40), text });
        return Response.json({ ok: true, leadId });
      }
      case "boss": {
        const text = String(action.text ?? "").trim().slice(0, 500);
        if (!text) throw new Error("Pesan kosong.");
        bossMessage(String(action.leadId), text);
        return Response.json({ ok: true });
      }
      case "skip":
        skipDays(Math.min(7, Math.max(1, Math.round(Number(action.days) || 1))));
        return Response.json({ ok: true });
      case "report":
        await createReport();
        return Response.json({ ok: true });
      case "reset":
        resetOffice();
        return Response.json({ ok: true });
      default:
        throw new Error("Aksi tidak dikenal.");
    }
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
