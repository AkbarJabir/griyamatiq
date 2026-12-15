import { VO_DELAY_SECONDS, type VideoLook, type VideoPlan, type VideoScene } from "@/remotion/types";
import type { VideoEditorResult } from "./agents";
import { AGENCY, contactLabel, DEFAULT_MUSIC, MUSIC } from "./sample";
import type { CreativeBrief, Listing, VideoClip } from "./types";

type Colors = Omit<VideoLook, "motion">;

const TOSKA: Colors = { main: "#0f766e", dark: "#0f172a", light: "#5eead4", accent: "#fbbf24" };
const BIRU: Colors = { main: "#1e40af", dark: "#0b1533", light: "#93c5fd", accent: "#fbbf24" };
const HIJAU: Colors = { main: "#15803d", dark: "#052e16", light: "#86efac", accent: "#facc15" };
const MARUN: Colors = { main: "#9f1239", dark: "#2a0a12", light: "#fda4af", accent: "#fbbf24" };
const EMAS: Colors = { main: "#a16207", dark: "#1c1408", light: "#fde68a", accent: "#fcd34d" };
const ORANYE: Colors = { main: "#c2410c", dark: "#1f0d05", light: "#fdba74", accent: "#fde047" };
const HITAM_EMAS: Colors = { main: "#854d0e", dark: "#0c0a09", light: "#fde68a", accent: "#facc15" };

type Middle = "harga" | "tur" | "lokasi";

/**
 * Konsep kreatif yang dipilih Editor Video dari data listing.
 * Konsep menentukan urutan bawaan adegan tengah, tempo, warna & gaya transisi.
 */
export const VIDEO_CONCEPTS = {
  hemat: {
    label: "Hemat & terjangkau",
    order: ["harga", "tur", "lokasi"] as Middle[],
    pace: [2, 3.2] as const,
    colors: [ORANYE, HIJAU, TOSKA],
    motion: "geser" as const,
  },
  keluarga: {
    label: "Hunian keluarga",
    order: ["tur", "harga", "lokasi"] as Middle[],
    pace: [2.5, 3.8] as const,
    colors: [TOSKA, HIJAU, BIRU],
    motion: "sapu" as const,
  },
  premium: {
    label: "Premium & elegan",
    order: ["tur", "lokasi", "harga"] as Middle[],
    pace: [3, 4.5] as const,
    colors: [HITAM_EMAS, MARUN, EMAS],
    motion: "pudar" as const,
  },
  lokasi: {
    label: "Unggul lokasi",
    order: ["lokasi", "tur", "harga"] as Middle[],
    pace: [2.5, 3.5] as const,
    colors: [BIRU, TOSKA, HIJAU],
    motion: "geser" as const,
  },
};
export type VideoConcept = keyof typeof VIDEO_CONCEPTS;
export const isConcept = (v: unknown): v is VideoConcept => typeof v === "string" && v in VIDEO_CONCEPTS;

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Campur warna hex dengan hitam (t < 0) atau putih (t > 0). */
function mix(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const target = t < 0 ? 0 : 255;
  const ch = (v: number) => Math.round(v + (target - v) * Math.abs(t)).toString(16).padStart(2, "0");
  return `#${ch(n >> 16)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

function brandColors(hex: string): Colors {
  const n = parseInt(hex.slice(1), 16);
  const luminance = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  // Logo berwarna terang (mis. kuning) digelapkan agar teks tetap terbaca di kartu putih.
  const main = luminance > 0.55 ? mix(hex, -(luminance - 0.45)) : hex;
  return { main, dark: mix(main, -0.8), light: mix(main, 0.6), accent: "#fbbf24" };
}

/**
 * Gaya video sesuai konsep: warna dari keluarga warna konsep (dipilih per listing agar rumah berbeda tidak sama),
 * atau dari logo developer bila ada (sama seperti brosur). Transisi mengikuti tempo konsep.
 */
export function pickLook(listing: Listing, concept: VideoConcept): VideoLook {
  const h = hash([listing.title, listing.location, listing.developer, listing.contactName, listing.contactPhone, listing.price].join("|"));
  const family = VIDEO_CONCEPTS[concept];
  const colors = listing.brandColor && /^#[0-9a-f]{6}$/i.test(listing.brandColor) ? brandColors(listing.brandColor) : family.colors[h % family.colors.length];
  return { ...colors, motion: family.motion };
}

/** Pengaman saja: durasi mengikuti isi naskah, tetapi rancangan AI yang kebablasan tetap dipangkas. */
const MAX_TOTAL_SECONDS = 90;
const MAX_TOUR_SCENES = 5;
/** Jeda setelah VO selesai, sebelum transisi ke adegan berikutnya. */
const VO_TAIL_SECONDS = 0.45;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const text = (v: unknown, max: number, fallback: string) => (String(v ?? "").trim() || fallback).slice(0, max);
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const voLine = (v: unknown) => {
  const line = String(v ?? "").trim().slice(0, 200);
  return line ? { text: line } : undefined;
};

/**
 * Rapikan rancangan Editor Video menjadi VideoPlan yang pasti valid: nomor klip benar, tiap klip dipakai sekali,
 * durasi tidak melebihi panjang klip. Pembuka selalu pertama & ajakan terakhir; urutan harga/tur/lokasi mengikuti konsep.
 */
export function buildVideoPlan(
  listing: Listing,
  brief: CreativeBrief,
  ai: VideoEditorResult,
  map?: VideoPlan["map"],
): { plan: VideoPlan; clipNotes: string[]; concept: VideoConcept } {
  const clips = listing.clips;
  const used = new Set<number>();
  const notes = new Map<number, string>();
  for (const c of ai.clips) {
    const i = Number(c?.klip) - 1;
    if (Number.isInteger(i) && clips[i] && c.isi) notes.set(i, String(c.isi).trim());
  }

  const take = (klip: unknown): VideoClip | undefined => {
    const i = Number(klip) - 1;
    if (!Number.isInteger(i) || !clips[i] || used.has(i)) return undefined;
    used.add(i);
    return clips[i];
  };
  const takeNext = () => take(clips.findIndex((_, i) => !used.has(i)) + 1);
  const seconds = (v: unknown, min: number, max: number, clip?: VideoClip) => {
    let s = clamp(Number(v) || (min + max) / 2, min, max);
    if (clip) s = Math.min(s, Math.max(1.5, clip.seconds - 0.2));
    return Math.round(s * 10) / 10;
  };
  const find = (kind: string) => ai.scenes.find((s) => s?.kind === kind);

  const open = find("pembuka");
  const openClip = take(open?.klip) ?? takeNext();
  const price = find("harga");
  const priceClip = take(price?.klip);

  const concept: VideoConcept = isConcept(ai.konsep) ? ai.konsep : "keluarga";
  const [paceMin, paceMax] = VIDEO_CONCEPTS[concept].pace;

  const tour: VideoScene[] = [];
  for (const s of ai.scenes.filter((x) => x?.kind === "tur")) {
    if (tour.length >= MAX_TOUR_SCENES) break;
    const i = Number(s.klip) - 1;
    const clip = take(s.klip);
    if (!clip) continue;
    tour.push({ kind: "tur", clip: clip.src, label: text(s.label, 24, capitalize(notes.get(i) ?? "Interior")), seconds: seconds(s.seconds, paceMin, paceMax, clip), vo: voLine(s.vo) });
  }
  // AI tidak memberi adegan tur yang valid: pakai klip yang tersisa.
  while (tour.length < 2) {
    const clip = takeNext();
    if (!clip) break;
    const i = clips.indexOf(clip);
    tour.push({ kind: "tur", clip: clip.src, label: capitalize(notes.get(i) ?? "Interior"), seconds: seconds((paceMin + paceMax) / 2, paceMin, paceMax, clip) });
  }

  const middle: Record<Middle, VideoScene[]> = {
    // Tanpa harga, adegan harga dilewati: tidak ada angka untuk dihitung naik di video.
    harga: listing.price ? [{ kind: "harga", clip: priceClip?.src, seconds: seconds(price?.seconds, 2.5, 4, priceClip), vo: voLine(price?.vo) }] : [],
    tur: tour,
    lokasi: [{ kind: "lokasi", seconds: seconds(find("lokasi")?.seconds, 4.5, 5.5), vo: voLine(find("lokasi")?.vo) }],
  };
  // Urutan tengah mengikuti rancangan AI (sesuai konsepnya); bagian yang tidak disebut AI memakai urutan bawaan konsep.
  const fallback = VIDEO_CONCEPTS[concept].order;
  const firstIndex = (kind: Middle) => {
    const i = ai.scenes.findIndex((s) => s?.kind === kind);
    return i >= 0 ? i : 100 + fallback.indexOf(kind);
  };
  const order = (["harga", "tur", "lokasi"] as Middle[]).sort((a, b) => firstIndex(a) - firstIndex(b));

  const scenes: VideoScene[] = [];
  if (openClip) {
    scenes.push({ kind: "pembuka", clip: openClip.src, headline: text(open?.headline, 32, brief.message), seconds: seconds(open?.seconds, 2.5, 4, openClip), vo: voLine(open?.vo) });
  }
  for (const kind of order) scenes.push(...middle[kind]);
  scenes.push({ kind: "ajakan", seconds: seconds(find("ajakan")?.seconds, 3, 4), vo: voLine(find("ajakan")?.vo) });

  const total = () => scenes.reduce((sum, s) => sum + s.seconds, 0);
  while (total() > MAX_TOTAL_SECONDS && scenes.filter((s) => s.kind === "tur").length > 1) {
    const last = scenes.findLastIndex((s) => s.kind === "tur");
    scenes.splice(last, 1);
  }

  return {
    concept,
    plan: {
      look: pickLook(listing, concept),
      price: listing.price,
      installment: listing.monthlyInstallment || undefined,
      focus: brief.focus,
      location: listing.location,
      nearby: brief.nearby,
      map,
      cta: text(brief.cta, 30, "Chat sekarang"),
      agency: { name: contactLabel(listing), whatsapp: listing.contactPhone ?? AGENCY.whatsapp },
      music: MUSIC[DEFAULT_MUSIC],
      scenes,
    },
    clipNotes: [...notes.entries()].sort(([a], [b]) => a - b).map(([i, isi]) => `Klip ${i + 1}: ${isi}`),
  };
}


/**
 * Sesuaikan durasi adegan dengan panjang VO-nya. Klip yang terlalu pendek diperlambat (maks. 2×)
 * agar gambar tidak habis sebelum narator selesai bicara.
 */
export function fitPlanToVoice(plan: VideoPlan, clips: VideoClip[]): VideoPlan {
  const clipLength = new Map(clips.map((c) => [c.src, c.seconds - 0.2]));
  const scenes = plan.scenes.map((scene): VideoScene => {
    if (!scene.vo?.seconds) return scene;
    const needed = Math.ceil((VO_DELAY_SECONDS + scene.vo.seconds + VO_TAIL_SECONDS) * 10) / 10;
    const seconds = Math.max(scene.seconds, needed);
    const clip = "clip" in scene && scene.clip ? clipLength.get(scene.clip) : undefined;
    const playbackRate = clip && seconds > clip ? Math.max(0.5, Math.floor((clip / seconds) * 100) / 100) : undefined;
    return { ...scene, seconds, playbackRate };
  });
  return { ...plan, scenes };
}

