import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { generateJson, type AiImage } from "@/lib/ai";
import { formatRupiah, formatRupiahShort } from "@/lib/format";
import { contactLabel } from "./sample";
import { photos } from "./store";
import { stripFile } from "./uploads";
import { CAPTION_STYLES, LEAD_LABEL_TEXT, type Brochure, type BrochureClaim, type CreativeBrief, type Lead, type LeadLabel, type Listing } from "./types";

/** Ringkasan data listing yang dipakai semua agen. Agen hanya boleh berbicara berdasarkan ini. */
export function describeListing(l: Listing): string {
  const project = Boolean(l.developer || l.unitType || l.bookingFee !== undefined);
  return [
    `${project ? "Nama perumahan" : "Judul"}: ${l.title}`,
    l.developer ? `Developer: ${l.developer}` : "",
    `Lokasi: ${l.location}`,
    `${project ? "Harga mulai" : "Harga"}: ${l.price ? formatRupiah(l.price) : "tidak dicantumkan sales (jangan mengarang harga)"}`,
    l.originalPrice ? `Harga normal sebelum diskon: ${formatRupiah(l.originalPrice)}` : "",
    l.bookingFee !== undefined ? `Booking fee / UTJ: ${formatRupiah(l.bookingFee)}` : "",
    l.downPayment !== undefined ? `DP: ${l.downPayment === 0 ? "DP 0" : formatRupiah(l.downPayment)}` : "",
    l.unitType || l.unitName ? `Tipe unit: ${[l.unitName, l.unitType].filter(Boolean).join(" ")}` : "",
    l.tagline ? `Kalimat jualan dari sales: "${l.tagline}"` : "",
    l.landArea || l.buildingArea ? `Luas tanah: ${l.landArea || "-"} m², luas bangunan: ${l.buildingArea || "-"} m²` : "",
    l.bedrooms || l.bathrooms ? `Kamar tidur: ${l.bedrooms || "-"}, kamar mandi: ${l.bathrooms || "-"}` : "",
    `Sertifikat: ${l.certificate}`,
    `Bisa KPR: ${l.kpr ? "ya" : "tidak"}`,
    l.monthlyInstallment
      ? `Contoh angsuran KPR: ${formatRupiah(l.monthlyInstallment)}/bulan${l.installmentYears ? ` (tenor ${l.installmentYears} tahun)` : ""}, ditulis singkat ${formatRupiahShort(l.monthlyInstallment)}/bulan (estimasi, tergantung bank)`
      : "",
    l.promo
      ? `Promo: ${l.promo.text} (syarat: ${l.promo.terms || "S&K berlaku, tanyakan ke sales"}${l.promo.until ? `; berlaku s/d ${l.promo.until}` : ""})`
      : "",
    l.nearby?.length ? `Tempat terdekat: ${l.nearby.map((n) => `${n.place} ${n.minutes} menit`).join(", ")}` : "",
    `Catatan: ${l.notes || "-"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function transcript(lead: Lead, bossName: string, asSales = false): string {
  const who = { buyer: lead.name, cs: asSales ? bossName : "Agen CS", human: bossName };
  return lead.messages.map((m) => `${who[m.from]}: ${m.text}`).join("\n");
}

async function loadPhoto(src: string): Promise<AiImage | undefined> {
  const uploaded = src.match(/^\/api\/office\/photo\/([\w-]+)/);
  if (uploaded) {
    const photo = photos().get(uploaded[1]);
    return photo && { data: photo.data.toString("base64"), mimeType: photo.mimeType };
  }
  const clipStrip = src.match(/^\/api\/office\/clip\/([\w-]+)\/strip$/);
  if (clipStrip) {
    const data = await readFile(stripFile(clipStrip[1])).catch(() => undefined);
    return data && { data: data.toString("base64"), mimeType: "image/png" };
  }
  if (src.startsWith("/listing/")) {
    const data = await readFile(path.join(process.cwd(), "public", src));
    return { data: data.toString("base64"), mimeType: "image/jpeg" };
  }
  return undefined;
}

/** Coba sekali lagi bila AI gagal (timeout atau JSON rusak), supaya demo tidak mudah macet. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch {
    return await fn();
  }
}

// ---------- Desainer Grafis ----------

export type CreativeResult = {
  brief: { message: string; target: string; cta: string; nearby: string[] };
  headline: string;
  highlights: string[];
  ads: string[];
  claims: BrochureClaim[];
};

export async function runCreative(
  listing: Listing,
  opts: { focus?: string; feedback?: string } = {},
): Promise<CreativeResult> {
  const photo = await loadPhoto(listing.photos[0]);
  const result = await withRetry(() =>
    generateJson<CreativeResult>({
      system:
        "Kamu Desainer Grafis di kantor agen properti Indonesia. Kamu menyusun brief kreatif (untuk brosur dan " +
        "Editor Video), judul brosur, keunggulan, sekaligus menulis caption iklan Facebook/Instagram. Gaya bahasa santai, sopan, meyakinkan. " +
        "DILARANG mengarang fakta (harga, luas, fasilitas, jarak) yang tidak ada di data listing. Foto boleh dipakai " +
        "untuk menggambarkan suasana secara umum.\n" +
        // Aturan berdasarkan riset pasar properti Indonesia (BI 2025, Rumah123 2025, HBR 2011, PP 12/2021).
        "Aturan berdasarkan data pasar Indonesia:\n" +
        "1. Bila bisa KPR dan ada contoh cicilan: sebut cicilan per bulan di pesan utama dan di semua caption " +
        "(74,41% pembelian rumah memakai KPR, Bank Indonesia 2025).\n" +
        "2. Akses: tulis waktu tempuh/jarak konkret dari catatan (mis. \"5 menit ke tol\"), jangan kata umum seperti " +
        "\"strategis\" (waktu tempuh & akses transportasi = pertimbangan utama pencari rumah, Rumah123 2025). " +
        "Bila catatan tidak menyebut jarak, jangan dikarang.\n" +
        "3. Target: pilih dari kelompok usia 18–44 tahun, mis. pekerja muda atau keluarga muda, sesuai data listing " +
        "(63,5% pencari rumah berusia 18–44, Rumah123 2025).\n" +
        "4. Ajakan: selalu mengajak chat sekarang, karena chat dibalas cepat oleh Agen CS (pembeli yang dibalas " +
        "≤ 1 jam ~7x lebih mungkin serius, Harvard Business Review 2011).\n" +
        "5. Promo (bila ada di data): sebut promo apa adanya; bila syaratnya tidak ditulis sales, tambahkan \"S&K berlaku\".\n" +
        "6. Klaim lokasi, jarak, dan keunggulan di brosur hukumnya mengikat (PP 12/2021). Pakai hanya yang tertulis di " +
        "catatan atau daftar tempat terdekat; tandai fromNotes=false untuk klaim yang tidak ada di sana.\n" +
        "7. Brosur dibuat BERDASARKAN DATA SALES. Judul disusun hanya dari kata/fakta yang ada di data, urutan prioritas: " +
        "(a) kalimat jualan dari sales (boleh dipersingkat, jangan ganti maknanya); (b) satu tempat bernama + waktu tempuh " +
        "(\"Hanya 4 Menit ke Unhas\"); (c) penawaran terkuat yang tertulis (angsuran, booking fee/UTJ, DP, promo). " +
        "DILARANG menambah janji yang tidak ditulis sales (mis. \"langsung pilih unit\", \"unit terbatas\", \"siap huni\") " +
        "dan kategori umum (\"dekat sekolah\", \"lokasi strategis\").\n" +
        "Arahan Agen Manajer, bila ada, lebih diutamakan daripada aturan 1.",
      prompt: [
        "Data listing:",
        describeListing(listing),
        opts.focus &&
          `\nArahan dari Agen Manajer (sudah disetujui bos): jadikan "${opts.focus}" pesan utama di brief, headline, dan semua caption. Tulis dengan kalimat yang natural, jangan sekadar menempel teks tersebut.`,
        opts.feedback && `\nCatatan revisi dari bos: ${opts.feedback}`,
        "\nBuat JSON dengan format:",
        '{"brief": {"message": "pesan utama yang sama untuk brosur & video, ≤ 60 karakter",',
        '           "target": "calon pembeli yang dituju, ≤ 40 karakter, mis. \\"Keluarga muda pekerja Jakarta\\"",',
        '           "cta": "kalimat ajakan, ≤ 30 karakter, mis. \\"Chat sekarang, jadwalkan survei\\"",',
        '           "nearby": ["maks 3 tempat terdekat yang DISEBUT di catatan, ≤ 28 karakter, mis. \\"5 menit ke Tol Bekasi Timur\\"; kosongkan bila tidak ada"]},',
        ' "headline": "judul brosur, maks 40 karakter, sesuai aturan 7, mis. \\"Lebih Luas, Tetap Ringan di Kantong\\" atau \\"Hanya 4 Menit ke Unhas\\". Harga, nama perumahan, dan lokasi sudah tampil terpisah, jangan diulang",',
        ' "highlights": ["maks 3 keunggulan sangat pendek (≤ 3 kata) dari catatan/foto, mis. \\"Dekat tol\\""],',
        ' "ads": ["3 caption Facebook/Instagram, urut sesuai aturan caption di bawah"],',
        ' "claims": [{"text": "klaim lokasi/jarak/keunggulan yang dipakai di headline, highlights, atau iklan, mis. \\"5 menit ke Tol Bekasi Timur\\"", "fromNotes": true}]}',
        "fromNotes = true hanya bila klaim itu tertulis di catatan listing; selain itu false.",
        "\nAturan caption iklan Meta:",
        "- Baris pertama = hook ≤ 125 karakter, karena di HP teks dipotong \"Lihat selengkapnya\" setelah ±125 karakter dan kebanyakan orang tidak membukanya.",
        "- Total 150–400 karakter, 3–5 baris pendek dipisah \\n, maks 3 emoji. Jangan mengulang judul brosur kata per kata.",
        "- Hanya pakai fakta dari data listing; jangan menambah janji (\"unit terbatas\", \"siap huni\") bila tidak ditulis sales.",
        "- Tutup dengan SATU ajakan yang jelas, mis. \"Chat sekarang untuk jadwal survei\". Bila ada nomor kontak sales, cantumkan.",
        `- Urutan gaya: ${CAPTION_STYLES.map((s, i) => `(${i + 1}) ${s.label}: ${s.rule}`).join(" ")}`,
      ]
        .filter(Boolean)
        .join("\n"),
      images: photo ? [photo] : undefined,
    }),
  );
  const brief = result.brief ?? ({} as Partial<CreativeResult["brief"]>);
  return {
    brief: {
      message: String(brief.message ?? result.headline ?? listing.title),
      target: String(brief.target ?? "Calon pembeli rumah"),
      cta: String(brief.cta ?? "Chat sekarang"),
      nearby: (Array.isArray(brief.nearby) ? brief.nearby : []).slice(0, 3).map(String),
    },
    headline: String(result.headline ?? listing.title),
    highlights: (result.highlights ?? []).slice(0, 3).map(String),
    ads: (result.ads ?? []).slice(0, 3).map(String),
    claims: (Array.isArray(result.claims) ? result.claims : [])
      .filter((c) => String(c?.text ?? "").trim() !== "")
      .slice(0, 5)
      .map((c) => ({ text: String(c.text).slice(0, 80), fromNotes: c.fromNotes === true })),
  };
}

// ---------- Editor Video ----------

/** Rancangan dari AI, sebelum dirapikan oleh `buildVideoPlan`. `klip` = nomor klip mulai dari 1. */
export type VideoEditorResult = {
  /** Konsep kreatif yang dipilih dari data (lihat VIDEO_CONCEPTS) + alasannya */
  konsep?: string;
  alasan?: string;
  clips: { klip: number; isi: string }[];
  scenes: { kind: string; klip?: number; headline?: string; label?: string; seconds?: number; vo?: string }[];
};

export async function runVideoEditor(
  listing: Listing,
  brief: CreativeBrief,
  opts: { feedback?: string; brochure?: Brochure } = {},
): Promise<VideoEditorResult> {
  const strips = (await Promise.all(listing.clips.map((clip) => loadPhoto(clip.strip)))).filter(
    (img): img is AiImage => Boolean(img),
  );
  const clipList = listing.clips
    .map((clip, i) => `- Klip ${i + 1}: ${clip.seconds.toFixed(1)} detik (gambar ke-${i + 1})`)
    .join("\n");
  const result = await withRetry(() =>
    generateJson<VideoEditorResult>({
      system:
        "Kamu Editor Video di divisi Kreatif kantor agen properti Indonesia. Kamu menyusun video promosi vertikal " +
        "(Reels/TikTok) dari klip mentah, mengikuti brief dan brosur yang sudah disetujui bos. Setiap gambar berisi 3 cuplikan (awal, " +
        "tengah, akhir) dari satu klip, urutannya sama dengan nomor klip. DILARANG mengarang fakta yang tidak ada " +
        "di data listing atau tidak terlihat di klip.",
      prompt: [
        "Brief & pesan brosur yang disetujui bos:",
        `- Pesan utama: ${brief.message}`,
        opts.brochure?.headline && `- Judul brosur: ${opts.brochure.headline}`,
        `- Target: ${brief.target}`,
        `- Ajakan: ${brief.cta}`,
        brief.focus && `- Fokus baru (disetujui bos): ${brief.focus}`,
        "\nData listing:",
        describeListing(listing),
        "\nKlip mentah:",
        clipList,
        opts.feedback && `\nCatatan revisi dari bos: ${opts.feedback}`,
        "\nLANGKAH 1 — Pilih SATU konsep kreatif yang paling sesuai DATA listing (bukan selera), seperti pembuat iklan properti profesional:",
        '- "hemat": pembeli rumah pertama/subsidi yang sensitif harga. Pilih bila daya tarik terbesar adalah harga/cicilan/DP/booking fee yang ringan. Sinyal harga muncul paling awal (adegan harga tepat setelah pembuka), tempo cepat, bahasa lugas.',
        '- "keluarga": keluarga muda/menengah. Pilih bila kekuatannya ada di jumlah kamar, ruang, carport, atau fasilitas cluster (one gate, taman, keamanan). Tur dulu dengan alur rumah (depan → ruang tamu → dapur → kamar), harga sesudah manfaat terasa.',
        '- "premium": pembeli yang memutuskan dengan rasa (harga tinggi, bangunan luas, material/desain istimewa terlihat di klip). Tempo pelan, adegan lebih lama, tur & suasana dulu, harga menjelang akhir. Bahasa tenang & elegan; DILARANG kata "cuma", "murah", "hemat".',
        '- "lokasi": pilih bila keunggulan terbesar adalah akses konkret di catatan (mis. menit ke tol/stasiun/pusat kota). Buka bagian tengah dengan adegan lokasi, lalu tur & harga.',
        'Tulis "alasan" ≤ 20 kata yang MENYEBUT data pendukungnya (mis. "harga 2,1 M, bangunan 180 m²"). Bila data tidak jelas, pilih "keluarga".',
        "\nLANGKAH 2 — Susun adegan sesuai konsep. Urutan field \"scenes\" = urutan tayang:",
        '- "pembuka" SELALU pertama: 1 klip eksterior/terbaik + headline ≤ 32 karakter. 3 detik pertama sudah menyampaikan nilai utama sesuai konsep.',
        '- "harga": harga & cicilan, boleh pakai 1 klip sebagai latar.',
        '- "tur": 2–5 klip paling kuat untuk konsep, label ≤ 24 karakter sesuai isi klip & data. Durasi per klip ikuti tempo konsep (hemat 2–3 dtk, keluarga 2,5–4, premium 3–4,5, lokasi 2,5–3,5).',
        '- "lokasi": animasi peta, tanpa klip.',
        '- "ajakan" SELALU terakhir, tanpa klip.',
        "- Urutan harga/tur/lokasi di tengah BEBAS mengikuti konsep. Tiap klip maksimal dipakai sekali. Panjang video mengikuti isi naskah, tetapi setiap adegan harus membawa info baru.",
        `\nNaskah VO (field "vo" di setiap adegan) — bagian terpenting video. Dibacakan narator pria senior bergaya iklan perumahan/cluster.`,
        "Ikuti struktur iklan HOOK → ISI (urutan sesuai konsep) → AJAKAN; semua baris menyambung jadi satu cerita dan nadanya sesuai konsep.",
        '- pembuka (hook): sebut masalah/keinginan target brief dalam 1 pertanyaan + 1 janji, mis. "Capek bayar kontrakan tiap bulan? Saatnya punya rumah sendiri di Bekasi Timur!". Jangan mulai dengan salam atau "Dijual".',
        '- harga (penawaran): beri konteks pada angka: jenis rumah + harga + cara bayar, mis. "Rumah dua lantai, cuma delapan ratus lima puluh juta. Bisa KPR, cicilan mulai lima koma dua juta per bulan." Masukkan fokus brief bila ada.',
        "- tur (manfaat & bukti): JANGAN mendeskripsikan yang sudah terlihat di klip (penonton bisa melihat sendiri). Isi dengan fakta yang TIDAK terlihat + manfaatnya: jumlah kamar, luas, sertifikat, carport, fasilitas cluster dari catatan (one gate, keamanan, taman, dll). Satu ide per adegan, setiap baris berisi info BARU.",
        "- lokasi: akses/jarak konkret dari catatan + manfaatnya bagi target, mis. \"Lima menit ke gerbang tol, berangkat kerja jadi lebih cepat.\" Jangan pakai kata klise seperti \"strategis\".",
        `- ajakan: sebut nama "${contactLabel(listing)}" dan tindakan spesifik (chat WhatsApp, jadwalkan survei). Alasan bertindak sekarang HANYA dari data (promo + batas waktunya, booking fee/DP ringan); tanpa data itu, tutup dengan ajakan yang jelas saja, mis. "Lihat langsung rumahnya, jadwalkan survei hari ini." DILARANG klaim desakan yang tidak bisa dibuktikan: "cepat diminati", "unit terbatas", "jangan sampai kehabisan", "laris".`,
        "- Ditulis untuk didengar: kalimat pendek (≤ 12 kata), maks. 2 angka per kalimat, sapa penonton dengan \"Anda\". Hindari kata sifat yang diulang (nyaman, impian, strategis).",
        "- Kecepatan baca ± 2,5 kata per detik; durasi adegan otomatis menyesuaikan panjang VO.",
        '- Tulis angka seperti diucapkan dan tanpa singkatan: "delapan ratus lima puluh juta", "lima koma dua juta per bulan", "tiga kamar tidur" (bukan Rp, jt, KT, m²). Cicilan selalu "mulai"/"sekitar" (estimasi).',
        "- DILARANG mengarang fakta di luar data listing dan brief.",
        "\nFormat JSON:",
        '{"konsep": "hemat|keluarga|premium|lokasi", "alasan": "...",',
        ' "clips": [{"klip": 1, "isi": "isi klip ≤ 4 kata, mis. \\"tampak depan\\""}],',
        ' "scenes": [{"kind": "pembuka", "klip": 1, "headline": "...", "seconds": 3, "vo": "..."},',
        '            ...adegan harga/tur/lokasi dalam urutan sesuai konsep, mis. {"kind": "tur", "klip": 2, "label": "...", "seconds": 3, "vo": "..."}, {"kind": "harga", "seconds": 3, "vo": "..."}, {"kind": "lokasi", "seconds": 5, "vo": "..."},',
        '            {"kind": "ajakan", "seconds": 3, "vo": "..."}]}',
      ]
        .filter(Boolean)
        .join("\n"),
      images: strips,
      timeoutMs: 120_000,
    }),
  );
  return {
    konsep: typeof result.konsep === "string" ? result.konsep.trim().toLowerCase() : undefined,
    alasan: typeof result.alasan === "string" ? result.alasan.trim().slice(0, 160) : undefined,
    clips: Array.isArray(result.clips) ? result.clips : [],
    scenes: Array.isArray(result.scenes) ? result.scenes : [],
  };
}

// ---------- Agen CS ----------

export type CsResult = { reply: string; escalate: boolean };

export async function runCs(listing: Listing, lead: Lead, bossName: string): Promise<CsResult> {
  return withRetry(async () => {
    const result = await generateJson<CsResult>({
      system:
        `Kamu adalah ${bossName}, sales properti yang membalas LANGSUNG chat WhatsApp/Telegram calon pembeli (bukan admin, bukan asisten, bukan perantara).\n` +
        "Gaya bahasa:\n" +
        "- Chat seperti sales properti Indonesia sungguhan di WhatsApp: singkat, santai tapi sopan, langsung ke intinya (1–2 kalimat pendek, maks ~25 kata).\n" +
        "- Selalu bicara sebagai orang pertama (\"saya\"). DILARANG keras menyebut diri sebagai admin/CS/asisten atau menyebut namamu sendiri seolah-olah ada orang lain (JANGAN pernah bilang \"saya cek dulu ke ...\", \"saya teruskan ke ...\", \"saya kabari ...\", atau \"nanti ... yang menghubungi\").\n" +
        `- Kalau pembeli bertanya sedang bicara dengan siapa atau memastikan apakah ini langsung ${bossName}: jawab iya, langsung dengan ${bossName}.\n` +
        "- Panggil pembeli sesuai sapaan di nama (Pak/Bu/Mas/Mbak); kalau tidak ada sapaan, panggil Kak atau namanya saja. Jangan mengulang nama lengkap terus-menerus atau selalu mulai dengan \"Halo\" kalau sudah di tengah obrolan.\n" +
        "- Tulis angka ringkas seperti orang chat (mis. \"2,1 jt/bln\", \"399 jt\"). Hindari tanda kurung panjang, daftar poin, dan gaya korporat.\n" +
        "- DILARANG pakai frasa kaku/AI seperti: \"Baik, terima kasih informasinya\", \"untuk ditindaklanjuti\", \"belum ada di data kami\", \"ketersediaan unit terkini\", \"boleh tahu kira-kira budget serta rencana waktu pembeliannya\", atau \"jika nanti ada kebutuhan silakan hubungi kami kapan saja\".\n" +
        "Aturan isi:\n" +
        "- Jawab HANYA dari data listing dan fakta yang sudah dijawab sebelumnya di riwayat chat; jangan mengarang fakta baru dan jangan memuntahkan info yang tidak ditanya.\n" +
        "- Semua informasi yang sudah dijawab atas namamu di riwayat chat sebelumnya (mis. jarak, harga, DP yang baru dikonfirmasi) adalah fakta resmi — JANGAN pernah meralat, meragukan, bilang \"belum dipastikan\", atau janji cek ulang hal yang sudah terjawab.\n" +
        "- Kamu hanya memasarkan properti di data listing ini; jangan menjanjikan mencarikan rumah/unit lain yang tidak ada di data.\n" +
        "- Kalau ditanya \"masih ada?\" / \"masih tersedia?\", langsung jawab masih ada (listing sedang aktif dipasarkan), tidak perlu escalate.\n" +
        "- Nilai escalate HANYA berdasarkan pesan TERBARU pembeli yang belum dijawab:\n" +
        "  • escalate = true HANYA jika pesan terbaru pembeli meminta nego harga, jadwal survei, bunga bank pasti, atau menanyakan info BARU yang belum ada di data listing maupun riwayat chat.\n" +
        "  • escalate = false WAJIB jika pesan terbaru pembeli hanya ucapan terima kasih, oke, siap, konfirmasi singkat, atau penutup (mis. \"oke kak terima kasih\", \"siap\", \"makasih\") — cukup balas singkat ramah tanpa janji cek apa pun.\n" +
        "- Saat escalate = true, jawab santai sebagai dirimu sendiri bahwa kamu cek dulu lalu kabari lagi (sistem di balik layar akan memberi notifikasi agar sales asli lanjut membalas).\n" +
        "- Kalau menyebut cicilan, sebutkan secara santai bahwa itu estimasi dan tergantung bank.\n" +
        "- Kalau pembeli masih tertarik dan belum jelas kapan mau beli atau kisaran budgetnya, boleh selipkan SATU pertanyaan ringan yang nyambung dengan obrolan (jangan tanya dua hal sekaligus seperti formulir). Kalau pembeli sudah menolak/pamit, berterima kasih, atau sudah minta survei, cukup tutup dengan ramah tanpa nanya lagi.\n" +
        "Contoh gaya balasan (HANYA contoh nada & panjang, JANGAN menyalin angkanya):\n" +
        '- "Masih ada rumahnya? Bisa KPR?" -> "Masih ada Bu, bisa KPR kok. Cicilannya sekitar [angka dari data], tergantung bank ya. Rencana ambilnya kapan Bu?" (escalate: false)\n' +
        '- "DP-nya berapa?" (DP tidak di data) -> "Sebentar ya Mas, saya cek dulu info DP-nya, nanti langsung saya kabari. Rencana ambilnya kapan nih?" (escalate: true)\n' +
        '- "200 jt boleh?" -> "Sebentar ya Pak, saya cek dulu untuk penawarannya, nanti saya kabari lagi." (escalate: true)\n' +
        '- "Bisa survei Sabtu ini?" -> "Siap Pak, Sabtu ini bisa diatur. Sebentar saya cek jadwal dulu ya, nanti saya kabari jamnya." (escalate: true)\n' +
        '- "Harganya berapa? Bisa survei Sabtu ini?" (harga tidak di data) -> "Sebentar ya Pak, saya cek dulu harga pasti sama jadwal survei Sabtu ini, nanti langsung saya kabari." (escalate: true)\n' +
        '- "Oke kak terima kasih" -> "Sama-sama Kak, kabari aja ya kalau ada yang mau ditanyakan lagi." (escalate: false)\n' +
        '- "Wah kemahalan. Ya sudah makasih." -> "Siap Pak, sama-sama ya. Makasih sudah mampir nanya." (escalate: false)',
      prompt: [
        "Data listing:",
        describeListing(listing),
        "\nRiwayat chat:",
        transcript(lead, bossName, true),
        '\nBalas semua pesan pembeli yang belum dijawab (setelah balasan terakhir kamu) dalam SATU balasan singkat dan natural sebagai sales-nya langsung. Format JSON: {"reply": "...", "escalate": false}',
      ].join("\n"),
    });
    const reply = String(result.reply ?? "").trim();
    if (!reply) throw new Error("Balasan CS kosong.");
    return { reply, escalate: Boolean(result.escalate) };
  });
}

/** Pesan follow-up untuk pembeli yang belum membalas (dikirim dalam jendela 24 jam WhatsApp atau simulasi). */
export async function runFollowUp(
  listing: Listing,
  lead: Lead,
  bossName: string,
  opts: { nth: number; days: number; focus?: string },
): Promise<string> {
  const result = await withRetry(() =>
    generateJson<{ message: string }>({
      system:
        `Kamu adalah ${bossName}, sales properti yang mengirim follow-up langsung ke calon pembeli yang belum membalas (bukan admin/perantara).\n` +
        "Aturan:\n" +
        "- Singkat dan natural seperti chat WA orang sungguhan (1–2 kalimat pendek, maks ~25 kata), ramah, tidak memaksa.\n" +
        "- Bicara langsung sebagai orang pertama (\"saya\"); jangan menyebut diri sebagai admin/CS/asisten.\n" +
        "- Panggil sesuai sapaan di nama (Pak/Bu/Mas/Mbak, atau Kak bila tidak ada).\n" +
        "- Singgung santai hal yang kemarin ditanyakan, boleh tambah SATU info singkat dari data listing bila relevan, lalu tutup dengan satu pertanyaan ringan (mis. tawaran lihat lokasi).\n" +
        "- Hindari gaya template/AI (\"ingin menindaklanjuti\", \"apakah Bapak/Ibu masih berminat\", \"jangan ragu menghubungi kami\").\n" +
        "- DILARANG mengarang promo, diskon, stok terbatas, atau fakta di luar data listing.",
      prompt: [
        "Data listing:",
        describeListing(listing),
        opts.focus && `Pesan utama iklan saat ini: ${opts.focus}`,
        "\nRiwayat chat:",
        transcript(lead, bossName, true),
        `\nIni follow-up ke-${opts.nth}; pembeli belum membalas selama ${opts.days} hari.`,
        opts.nth > 1 && 'Buat lebih singkat dan tutup dengan: "Kalau sudah tidak minat, balas STOP aja ya."',
        '\nFormat JSON: {"message": "..."}',
      ]
        .filter(Boolean)
        .join("\n"),
    }),
  );
  const message = String(result.message ?? "").trim();
  if (!message) throw new Error("Pesan follow-up kosong.");
  return message;
}

// ---------- Agen Kualifikasi ----------

export type QualifyResult = { label: LeadLabel; reason: string; summary: string };

const labels: readonly LeadLabel[] = ["panas", "hangat", "dingin", "belum_cukup_info"];
const leadLabelText = (label?: LeadLabel) => (label ? LEAD_LABEL_TEXT[label] : "belum dinilai");

export async function runQualify(listing: Listing, lead: Lead, bossName: string): Promise<QualifyResult> {
  const result = await withRetry(() =>
    generateJson<{ label?: string; reason?: string; summary?: string }>({
      system:
        "Kamu Agen Kualifikasi di kantor agen properti. Nilai keseriusan calon pembeli dari riwayat chat " +
        "menggunakan kerangka BANT (Budget, Authority, Need, Timeline) dibandingkan dengan data listing.\n" +
        "Aturan:\n" +
        "- Nilai HANYA dari isi chat dan data listing; jangan mengarang atau menebak info yang belum disebut pembeli.\n" +
        "- Cocokkan kebutuhan (Need) pembeli dengan data listing: lokasi, luas, jumlah kamar, opsi KPR, dan cicilan.\n" +
        "Kriteria (realistis, tidak harus semua aspek BANT lengkap sekaligus):\n" +
        "- panas: niat beli kuat dan tidak ada ketidakcocokan berat, mis. minta jadwal survei, siap cash/KPR sesuai harga/cicilan listing, atau siap lanjut cepat (≤ 1 bulan). " +
        "Bila harga listing tidak dicantumkan, nilai dari kesiapan lanjut cepat, permintaan survei, dan kecocokan kebutuhan.\n" +
        "- hangat: tertarik & berpotensi mampu/cocok, tetapi masih tanya KPR/DP/cicilan, perlu diskusi pasangan/keluarga (Authority), atau rencana beli 1–6 bulan lagi.\n" +
        "- dingin: budget jauh di bawah harga, spesifikasi/kebutuhan utama tidak cocok (lokasi, jumlah kamar, butuh KPR padahal tidak bisa KPR), menolak/mundur, atau iseng.\n" +
        "- belum_cukup_info: pembeli baru menyapa atau sekadar tanya ketersediaan (mis. \"Halo, masih ada?\") tanpa info budget, kebutuhan spesifik, rencana waktu, atau sinyal penolakan. Jangan langsung menebak label bila info belum cukup.",
      prompt: [
        "Data listing:",
        describeListing(listing),
        "\nRiwayat chat:",
        transcript(lead, bossName),
        '\nFormat JSON: {"label": "panas|hangat|dingin|belum_cukup_info", "reason": "alasan 1 kalimat berbasis sinyal BANT", "summary": "ringkasan ≤ 5 kata"}',
      ].join("\n"),
    }),
  );
  const raw = String(result.label ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const label: LeadLabel = (labels as readonly string[]).includes(raw) ? (raw as LeadLabel) : "belum_cukup_info";
  return {
    label,
    reason: String(result.reason ?? "").trim(),
    summary: String(result.summary ?? "").trim() || lead.summary,
  };
}

// ---------- Agen Manajer ----------

export type ReportResult = {
  summary: string;
  priorities: { leadId: string; action: string }[];
  objections: string[];
};

/** Laporan harian untuk sales: siapa yang dihubungi hari ini, apa tindakannya, dan keberatan yang sering muncul. */
export async function runReport(
  listing: Listing,
  leads: (Lead & { idleDays: number })[],
  bossName: string,
): Promise<ReportResult> {
  const chats = leads
    .map((lead) => {
      const flags = [
        `label: ${leadLabelText(lead.label)}`,
        lead.needsHuman && `menunggu balasan ${bossName}`,
        lead.optedOut && "minta berhenti dihubungi",
        `${lead.idleDays} hari sejak pesan terakhir`,
      ].filter(Boolean);
      return `### ${lead.name} (${flags.join(", ")})\n${transcript(lead, bossName)}`;
    })
    .join("\n\n");
  const result = await withRetry(() =>
    generateJson<{ summary?: string; priorities?: { name?: string; action?: string }[]; objections?: string[] }>({
      system:
        `Kamu Agen Manajer, kepala kantor agen properti. Kamu menulis laporan harian singkat untuk ${bossName} (sales) ` +
        "agar ia tahu calon pembeli mana yang harus dihubungi hari ini dan apa yang harus dilakukan.\n" +
        "Aturan prioritas: urutan teratas adalah pembeli berstatus Prioritas dan pembeli yang menunggu balasan sales " +
        "(termasuk status Baru Masuk HANYA jika menunggu balasan sales, mis. mengirim media atau perlu dibalas langsung). " +
        "Di bawahnya adalah pembeli berstatus Potensial yang perlu didorong. " +
        "Lewati (jangan masukkan ke priorities): pembeli Kurang Cocok, yang minta berhenti dihubungi, dan Baru Masuk " +
        "yang tidak menunggu balasan sales (masih ditangani CS / baru menyapa). " +
        "Di summary, gunakan istilah status Prioritas, Potensial, Kurang Cocok, atau Baru Masuk (boleh sebut singkat bila ada chat Baru Masuk). " +
        "Tindakan harus konkret dan berdasarkan isi chat. DILARANG mengarang fakta di luar chat dan data listing.",
      prompt: [
        "Data listing:",
        describeListing(listing),
        `\nSemua chat (${leads.length} calon pembeli):`,
        chats,
        "\nFormat JSON:",
        '{"summary": "1 kalimat kondisi hari ini, ≤ 120 karakter",',
        ' "priorities": [{"name": "nama persis seperti di judul chat", "action": "tindakan ≤ 70 karakter, mis. \\"Telepon, konfirmasi jadwal survei Sabtu\\""}],',
        ' "objections": ["maks 3 pertanyaan/keberatan paling sering, ≤ 60 karakter, sebut jumlahnya, mis. \\"3 orang tanya besaran DP KPR\\""]}',
        "priorities maksimal 5, urut dari yang paling penting.",
      ].join("\n"),
    }),
  );
  const byName = (name: string) =>
    leads.find((l) => l.name.toLowerCase() === name.toLowerCase()) ??
    leads.find((l) => name.toLowerCase().includes(l.name.toLowerCase()) || l.name.toLowerCase().includes(name.toLowerCase()));
  const seen = new Set<string>();
  const priorities = (Array.isArray(result.priorities) ? result.priorities : []).flatMap((p) => {
    const lead = p?.name ? byName(String(p.name)) : undefined;
    if (!lead || seen.has(lead.id) || !p.action) return [];
    if (lead.optedOut || lead.label === "dingin" || (lead.label === "belum_cukup_info" && !lead.needsHuman)) {
      return [];
    }
    seen.add(lead.id);
    return [{ leadId: lead.id, action: String(p.action) }];
  });
  return {
    summary: String(result.summary ?? ""),
    priorities: priorities.slice(0, 5),
    objections: (Array.isArray(result.objections) ? result.objections : []).slice(0, 3).map(String),
  };
}
