/** Ukuran video promosi: vertikal 9:16 untuk Reels / TikTok / Story. */
export const VIDEO = { width: 1080, height: 1920, fps: 30 } as const;

/** Lama transisi antar-adegan (frame). Transisi menumpuk dua adegan, jadi total video sedikit lebih pendek. */
export const TRANSITION_FRAMES = 12;

/** Baris VO satu adegan. `src` & `seconds` terisi setelah suara direkam; tanpa itu video tetap jalan tanpa suara. */
export type SceneVoice = { text: string; src?: string; seconds?: number };

/** VO mulai sedikit setelah adegan dimulai, agar tidak bertabrakan dengan transisi. */
export const VO_DELAY_SECONDS = 0.25;

type SceneBase = {
  seconds: number;
  vo?: SceneVoice;
  /** < 1 = klip diperlambat agar cukup panjang untuk VO-nya */
  playbackRate?: number;
};

/** Satu adegan di video. Urutan & durasi disusun Editor Video sesuai brief. */
export type VideoScene = SceneBase &
  (
    | { kind: "pembuka"; clip: string; headline: string }
    | { kind: "harga"; clip?: string }
    | { kind: "tur"; clip: string; label: string }
    | { kind: "lokasi" }
    | { kind: "ajakan" }
  );

/** Gaya visual per listing: warna (dari logo developer atau dipilih dari data listing) & pola transisi. */
export type VideoLook = {
  main: string;
  dark: string;
  light: string;
  accent: string;
  motion: "geser" | "sapu" | "pudar";
};

/** Semua data yang dibutuhkan untuk menggambar video. Harus bisa di-serialize (dikirim ke renderer). */
export type VideoPlan = {
  /** Kosong = gaya bawaan (toska) */
  look?: VideoLook;
  /** Rupiah, mis. 850000000. Tidak ada = adegan harga dilewati */
  price?: number;
  installment?: number;
  /** Pesan yang ditonjolkan setelah usulan Manajer, mis. "Cicilan mulai Rp 5,2 jt/bulan" */
  focus?: string;
  location: string;
  nearby: string[];
  /** Gambar peta jauh & dekat (berpusat di lokasi). Kosong = adegan lokasi berupa infografis. */
  map?: { far: string; near: string };
  /** Kalimat ajakan dari brief, mis. "Chat sekarang, jadwalkan survei" */
  cta: string;
  agency: { name: string; whatsapp: string };
  /** Backsound (bebas royalti), diputar berulang sepanjang video dan mengecil saat narator bicara. */
  music?: string;
  /** Alamat server aset saat render MP4 (untuk font). Kosong = server kantor. */
  assetBase?: string;
  scenes: VideoScene[];
};

export const sceneFrames = (scene: VideoScene) => Math.round(scene.seconds * VIDEO.fps);

/** Rentang frame (global) saat narator bicara, untuk mengecilkan musik di bawah suara. */
export function voiceWindows(plan: VideoPlan): [number, number][] {
  const out: [number, number][] = [];
  let start = 0;
  plan.scenes.forEach((scene, i) => {
    if (i > 0) start -= TRANSITION_FRAMES;
    if (scene.vo?.src && scene.vo.seconds) {
      const from = start + Math.round(VO_DELAY_SECONDS * VIDEO.fps);
      out.push([from, from + Math.round(scene.vo.seconds * VIDEO.fps)]);
    }
    start += sceneFrames(scene);
  });
  return out;
}

export function planDurationInFrames(plan: VideoPlan): number {
  const frames = plan.scenes.reduce((sum, s) => sum + sceneFrames(s), 0);
  return Math.max(1, frames - Math.max(0, plan.scenes.length - 1) * TRANSITION_FRAMES);
}

export const planSeconds = (plan: VideoPlan) => Math.round(planDurationInFrames(plan) / VIDEO.fps);
