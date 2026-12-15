import type { Agent, Listing, OfficeState, VideoClip } from "./types";

/** Nama sales/bos yang dipakai agen. Bisa diganti lewat BOSS_NAME di .env.local. */
export const BOSS_NAME = process.env.BOSS_NAME?.trim() || "Bu Rina";

/** Identitas kantor di brosur. Nomor WhatsApp fiktif untuk demo; ganti dengan nomor asli agen. */
export const AGENCY = {
  name: process.env.AGENCY_NAME?.trim() || "Rina Properti",
  whatsapp: "0812-0000-2026",
};

/** Nama yang disebut di ajakan video: nama sales dulu, lalu developer, nama kantor contoh hanya bila keduanya kosong. */
export const contactLabel = (l: Listing) => l.contactName || l.developer || AGENCY.name;

/** Foto contoh yang bisa dipilih di form (sumber: public/listing/SUMBER.txt). */
export const samplePhotos = ["/listing/rumah-1.jpg", "/listing/rumah-2.jpg"];

/** Backsound berlisensi CC0 1.0 Public Domain dari OpenGameArt (public/musik/SUMBER.txt). */
export const MUSIC = {
  "real-estate": "/musik/real-estate.mp3",
  "upbeat-happy": "/musik/upbeat-happy.mp3",
  inspiring: "/musik/inspiring.mp3",
} as const;
export const DEFAULT_MUSIC: keyof typeof MUSIC = "real-estate";

/** Klip video contoh dari Pexels (public/listing/klip/SUMBER.txt). Nama file tidak dikirim ke AI. */
export const sampleClips: VideoClip[] = [
  ["depan", 6.67],
  ["ruang-tamu", 7.01],
  ["dapur", 12.25],
  ["kamar", 6.84],
  ["kamar-mandi", 7.31],
  ["depan-2", 5.84],
  ["lingkungan", 7.81],
].map(([name, seconds]) => ({
  src: `/listing/klip/${name}.mp4`,
  seconds: Number(seconds),
  strip: `/listing/klip/strip/${name}.jpg`,
}));

/**
 * Contoh info yang ditempel sales ke kolom "Info perumahan", agar demo cepat.
 * Proyek & developer fiktif; angka mengacu ke Rumah123 lalu diubah.
 */
export const sampleInfoText = [
  "Perumahan Griya Asri Tambun, Bekasi Timur. Developer: Asri Land.",
  "Tipe 110/90, 2 lantai, 3 kamar tidur, 2 kamar mandi, carport 1 mobil. SHM.",
  "Harga mulai 850 juta (normal 900 juta). Booking fee 5 juta. Bisa KPR, estimasi cicilan 5,2 juta/bulan.",
  "Promo free biaya KPR untuk 10 pembeli pertama, berlaku sampai 31 Januari 2027.",
  "5 menit ke gerbang tol Bekasi Timur, 10 menit ke Stasiun Tambun, dekat sekolah dan pasar.",
].join("\n");

/** Jam default laporan harian otomatis Agen Manajer (08:00). */
export const DEFAULT_REPORT_HOUR = 8;

function initialAgents(reportHour = DEFAULT_REPORT_HOUR): Agent[] {
  const hourText = `${String(reportHour).padStart(2, "0")}:00`;
  return [
    { id: "desainer", name: "Desainer Grafis", role: "Brief, teks iklan & brosur", status: "idle", task: "Menunggu listing baru" },
    { id: "video", name: "Editor Video", role: "Video promosi", status: "idle", task: "Menunggu brosur disetujui" },
    { id: "cs", name: "Agen CS", role: "Layanan pelanggan", status: "idle", task: "Menunggu brosur & video disetujui" },
    { id: "kualifikasi", name: "Agen Kualifikasi", role: "Penilai lead", status: "idle", task: "Menunggu chat masuk" },
    { id: "manajer", name: "Agen Manajer", role: "Kepala kantor", status: "idle", task: `Jadwal laporan harian ${hourText}` },
  ];
}

export function createInitialState(
  integrations: OfficeState["integrations"] = { whatsapp: false, metaAds: false, telegram: false },
  reportHour = DEFAULT_REPORT_HOUR,
): OfficeState {
  return {
    bossName: BOSS_NAME,
    integrations,
    dayOffset: 0,
    reportHour,
    agents: initialAgents(reportHour),
    reports: [],
    approvals: [],
    leads: [],
    notifications: [],
    log: [],
  };
}
