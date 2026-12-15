import type { VideoPlan } from "@/remotion/types";

/** Ukuran potongan unggahan klip. Harus < 10 MB karena proxy Next.js memotong body yang lebih besar. */
export const CLIP_CHUNK_BYTES = 8 * 1024 * 1024;

/** Struktur data "papan kerja bersama" kantor. Semua agen membaca & menulis ke sini. */

/** Divisi Kreatif: desainer (brief, teks iklan & brosur), video (editor video). */
export type AgentId = "desainer" | "video" | "cs" | "kualifikasi" | "manajer";

export type AgentStatus = "idle" | "working" | "online" | "done" | "needs_approval";

export type Agent = {
  id: AgentId;
  name: string;
  role: string;
  status: AgentStatus;
  task: string;
  /** 0-100, hanya dipakai saat status "working" */
  progress?: number;
};

export type Listing = {
  /** Nama proyek/perumahan, mis. "Griya Harmoni" */
  title: string;
  location: string;
  /** Harga (rupiah). Untuk proyek rumah baru = harga mulai. Kosong = brosur menulis "Hubungi kami" */
  price?: number;
  /** m²; 0 = tidak diisi sales (tidak ditampilkan) */
  landArea: number;
  buildingArea: number;
  bedrooms: number;
  bathrooms: number;
  certificate: string;
  kpr: boolean;
  /** Contoh cicilan per bulan, untuk materi promosi */
  monthlyInstallment?: number;
  /** Tenor (tahun) untuk contoh cicilan di atas, mis. 20 */
  installmentYears?: number;
  /** Nama tipe dari developer, mis. "Cendana" */
  unitName?: string;
  /** Kalimat jualan yang ditulis sales sendiri, mis. "Lebih luas, lebih nyaman, tetap ringan di kantong" */
  tagline?: string;
  /** Kontak di brosur; kosong = nama bos & nomor kantor */
  contactName?: string;
  contactPhone?: string;
  /** Promo hanya boleh tampil bersama syarat & batas waktunya. */
  promo?: ListingPromo;
  /** Nama developer, mis. "Nusantara Land" */
  developer?: string;
  /** Tipe unit, mis. "40/72" (luas bangunan/luas tanah) */
  unitType?: string;
  /** Harga sebelum diskon, ditampilkan dicoret */
  originalPrice?: number;
  bookingFee?: number;
  /** Uang muka (rupiah); 0 = DP 0 */
  downPayment?: number;
  /** Tempat penting terdekat + waktu tempuh, mis. Unhas 4 menit */
  nearby?: NearbyPlace[];
  /** Warna utama brosur (hex), diambil dari logo developer */
  brandColor?: string;
  /** Foto rumah; [0] = foto utama brosur */
  photos: string[];
  logo?: string;
  floorPlan?: string;
  /** Klip video mentah untuk Editor Video */
  clips: VideoClip[];
  notes: string;
  /** Teks asli yang ditempel sales; dipakai apa adanya sebagai salah satu saran caption */
  salesText?: string;
  /** Link Google Maps yang ditempel agen (untuk referensi) */
  mapsUrl?: string;
  /** Titik persis dari link Google Maps; tanpa ini peta video mencari nama lokasi */
  geo?: { lat: number; lon: number };
};

export type NearbyPlace = { place: string; minutes: number };

/** Jenis gambar yang diunggah sales. "lainnya" disimpan tapi belum dipakai di brosur. */
export const IMAGE_KINDS = [
  { id: "foto", label: "Foto rumah" },
  { id: "denah", label: "Denah" },
  { id: "logo", label: "Logo developer" },
  { id: "lainnya", label: "Lainnya" },
] as const;

export type ImageKind = (typeof IMAGE_KINDS)[number]["id"];

/** `src` = path gambar contoh (/listing/...) atau data URL hasil unggah. */
export type ListingImage = { src: string; kind: ImageKind };

export type ListingPromo = {
  /** mis. "Free biaya KPR" */
  text: string;
  /** mis. "Untuk 5 pembeli pertama". Kosong = brosur menulis "S&K berlaku" */
  terms?: string;
  /** Tanggal terakhir promo, format YYYY-MM-DD. Kosong = tanpa batas waktu tertulis */
  until?: string;
};

/** Klaim di brosur/iklan yang wajib benar karena brosur jadi bagian perjanjian (PP 12/2021 Pasal 22B). */
export type BrochureClaim = {
  text: string;
  /** false = tidak ditemukan di catatan agen, kemungkinan dikarang AI */
  fromNotes: boolean;
};

/** Satu klip video mentah. `strip` = gambar 3 cuplikan (awal, tengah, akhir) agar AI bisa "melihat" isinya. */
export type VideoClip = {
  src: string;
  seconds: number;
  strip: string;
};

/**
 * Data listing setelah dicek sales. `images` = semua gambar beserta jenisnya.
 * `clipIds` = klip video unggahan (/api/office/clip/...); kosong = klip contoh.
 */
export type ListingInput = Omit<Listing, "photos" | "clips" | "logo" | "floorPlan"> & {
  images: ListingImage[];
  clipIds?: string[];
};

/** Hasil AI membaca teks bebas + gambar dari sales. Angka yang tidak disebut = kosong, bukan tebakan. */
export type ListingDraft = Partial<Omit<ListingInput, "images" | "clipIds" | "promo">> & {
  promo?: Partial<ListingPromo>;
  /** Jenis tiap gambar, urutannya sama dengan gambar yang dikirim */
  imageKinds: ImageKind[];
};

/** Arahan kreatif dari Desainer yang juga dipakai Editor Video agar pesan brosur dan video sama. */
export type CreativeBrief = {
  version: number;
  /** Pesan utama, mis. "Rumah siap huni dekat tol, cicilan ringan" */
  message: string;
  target: string;
  cta: string;
  /** Tempat terdekat dari catatan listing, mis. "5 menit ke Tol Bekasi Timur" */
  nearby: string[];
  focus?: string;
};

export type PromoVideoState = {
  /** Berubah setiap video disusun ulang */
  id: string;
  version: number;
  plan: VideoPlan;
  /** Isi tiap klip menurut Editor Video, mis. "Klip 1: tampak depan" */
  clipNotes: string[];
  status: "draft" | "approved";
};

/** Pola tata letak brosur (4 keluarga tata letak). */
export const BROCHURE_LAYOUTS = [
  { id: "strip", label: "Penawaran di atas" },
  { id: "panel", label: "Judul–foto–panel" },
  { id: "belah", label: "Belah dua" },
  { id: "penuh", label: "Foto penuh" },
] as const;

/** Warna brosur. "logo" = diturunkan dari warna logo developer (hanya bila logo diunggah). */
export const BROCHURE_PALETTES = [
  { id: "emas", label: "Emas" },
  { id: "hijau", label: "Hijau" },
  { id: "navy", label: "Biru navy" },
  { id: "toska", label: "Toska" },
  { id: "oranye", label: "Oranye" },
  { id: "marun", label: "Marun" },
  { id: "logo", label: "Warna logo" },
] as const;

export type BrochureLayout = (typeof BROCHURE_LAYOUTS)[number]["id"];
export type BrochurePalette = (typeof BROCHURE_PALETTES)[number]["id"];
export type BrochureDesign = { layout: BrochureLayout; palette: BrochurePalette };

/** 3 gaya caption AI. Caption AI ke-1 memakai gaya ke-1, dst. */
export const CAPTION_STYLES = [
  { label: "Manfaat dulu", rule: "buka dengan hasil yang didapat pembeli (mis. cicilan ringan, waktu tempuh), lalu 2–3 fakta pendukung." },
  { label: "Masalah → solusi", rule: "buka dengan pertanyaan masalah target (mis. \"Masih ngontrak?\"), lalu tunjukkan rumah ini sebagai jalan keluarnya." },
  { label: "Penawaran", rule: "buka dengan penawaran terkuat yang tertulis (angsuran/UTJ/DP/promo), lalu syaratnya bila ada." },
] as const;

export type Brochure = {
  /** Berubah setiap brosur dibuat ulang; dipakai agar gambar brosur tidak ter-cache */
  id: string;
  version: number;
  /** 2 pilihan desain berbeda (pola + warna); sales memilih satu sebelum menyetujui */
  options: BrochureDesign[];
  /** Indeks `options` yang dipilih sales; dipakai untuk unduhan & iklan */
  chosen: number;
  headline: string;
  /** Sorotan yang ditampilkan sebagai label kecil di brosur */
  tags: string[];
  /** Pesan utama yang ditonjolkan, mis. cicilan (diisi setelah usulan Manajer) */
  focus?: string;
  /** Saran caption dari AI, urut sesuai CAPTION_STYLES */
  ads: string[];
  /** Caption asli dari teks yang ditempel sales */
  salesCaption?: string;
  /** Klaim lokasi/keunggulan yang harus dicek bos sebelum menyetujui */
  claims: BrochureClaim[];
  status: "draft" | "approved";
};

export type LeadLabel = "panas" | "hangat" | "dingin" | "belum_cukup_info";

export const LEAD_LABEL_TEXT: Record<LeadLabel, string> = {
  panas: "Prioritas",
  hangat: "Potensial",
  dingin: "Kurang Cocok",
  belum_cukup_info: "Baru Masuk",
};

export type ChatMessage = {
  from: "buyer" | "cs" | "human";
  text: string;
  at: string;
  /** Waktu kantor (ms, ikut maju saat "lompat hari") */
  ts: number;
  followUp?: boolean;
};

/** Identitas pembeli di WhatsApp. `userId` = BSUID, dipakai bila nomor HP disembunyikan (fitur username). */
export type WhatsAppContact = { waId?: string; userId?: string };

export type Lead = {
  id: string;
  name: string;
  summary: string;
  label?: LeadLabel;
  reason?: string;
  messages: ChatMessage[];
  /** Diketik langsung oleh presenter, bukan pembeli simulasi */
  live?: boolean;
  /** Agen CS meneruskan chat ini ke bos */
  needsHuman?: boolean;
  /** Ada = chat masuk lewat WhatsApp sungguhan, balasan ikut dikirim ke sana */
  wa?: WhatsAppContact;
  /** Ada = chat masuk lewat bot Telegram (demo), balasan ikut dikirim ke sana */
  tg?: { chatId: number };
  /** Jumlah follow-up sejak pesan terakhir pembeli */
  followUps?: number;
  /** Pembeli membalas "stop": tidak di-follow-up lagi */
  optedOut?: boolean;
  bossReminded?: boolean;
};

export type Approval = {
  id: string;
  from: AgentId;
  kind: "brosur" | "video" | "iklan";
  title: string;
  text: string;
};

export type Notification = {
  id: string;
  leadId: string;
  text: string;
};

export type LogEntry = {
  at: string;
  actor: AgentId | "bos" | "sistem";
  text: string;
};

/** Kampanye Click-to-WhatsApp di Meta Ads untuk listing aktif. */
export type MetaAdsState = {
  campaignId: string;
  adSetId: string;
  area: string;
  url: string;
  version: number;
  status: "paused" | "active";
  liveAdIds: string[];
  /** Iklan versi terbaru yang menunggu persetujuan tayang */
  pendingAdIds: string[];
};

export type ReportTrigger = "jadwal" | "manual" | "simulasi";

/** Laporan harian Agen Manajer untuk sales. */
export type SalesReport = {
  id: string;
  /** Jam kantor saat laporan dibuat, mis. "H+3 09:12" */
  at: string;
  trigger?: ReportTrigger;
  total: number;
  counts: Record<LeadLabel, number>;
  summary: string;
  /** Siapa yang dihubungi hari ini, urut dari yang paling penting */
  priorities: { leadId: string; name: string; label?: LeadLabel; action: string }[];
  /** Pertanyaan/keberatan yang paling sering muncul */
  objections: string[];
};

export type OfficeState = {
  bossName: string;
  /** Integrasi yang aktif (kredensial terisi di .env.local) */
  integrations: {
    whatsapp: boolean;
    metaAds: boolean;
    telegram: boolean;
    /** Username bot setelah tersambung, untuk link & QR t.me */
    telegramBot?: string;
  };
  /** Hari yang sudah dilompati untuk simulasi follow-up */
  dayOffset: number;
  /** Jam pengiriman laporan harian otomatis (0–23 waktu lokal server, default 8 = 08:00) */
  reportHour: number;
  metaAds?: MetaAdsState;
  /** Kosong sampai bos mengisi form listing */
  listing?: Listing;
  agents: Agent[];
  brief?: CreativeBrief;
  brochure?: Brochure;
  video?: PromoVideoState;
  report?: SalesReport;
  /** Riwayat laporan Agen Manajer yang tampil sebagai percakapan di halaman chat */
  reports: SalesReport[];
  approvals: Approval[];
  leads: Lead[];
  notifications: Notification[];
  log: LogEntry[];
};
