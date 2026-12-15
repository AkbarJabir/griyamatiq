# Griyamatiq — Kantor Virtual AI untuk Agen Properti

Kantor virtual berisi 5 agen AI untuk agen properti / agency kecil:

| Agen | Tugas |
|---|---|
| Desainer Grafis | Menulis brief (pesan utama, target, ajakan), judul & teks iklan dengan AI, lalu menyusun 2 pilihan brosur dari template |
| Editor Video | Setelah brosur disetujui: melihat cuplikan klip mentah, menyusun video promosi 9:16 (Remotion) + menulis naskah VO sesuai brief |
| CS | Membalas chat pembeli (hanya dari data listing), mengalihkan nego/survei/DP ke Bos |
| Kualifikasi | Memberi label lead **Prioritas** (panas) / **Potensial** (hangat) / **Kurang Cocok** (dingin) / **Baru Masuk** (info belum cukup) + alasan |
| Manajer | Membaca semua chat, membuat laporan harian: siapa yang perlu dihubungi hari ini + pertanyaan yang paling sering muncul |

Semua perubahan materi pemasaran harus disetujui manusia (Bos).

**Akun demo** (sandi `demo123`): `pro@griyamatiq.demo` membuka semua agen; `gratis@griyamatiq.demo` hanya membuka
Desainer Grafis (brosur), agen lain terkunci.

## Cara menjalankan

Syarat: Node.js 20+, dan laptop sudah login GitHub Copilot (agen memakai Copilot SDK).

```bash
cd app
npm install
copy .env.example .env.local   # sesuaikan AI_MODEL bila perlu
npm run dev
```

Buka http://localhost:3000.

**Login Copilot (sekali saja per laptop).** Jika log menampilkan `No GitHub OAuth token` atau
`Belum login Copilot`, jalankan:

```bash
npx @github/copilot login
```

Ikuti kode yang muncul di browser, lalu hentikan server (Ctrl+C) dan jalankan ulang `npm run dev`.

**VO narator video (opsional).** Suara narator dibuat dengan Gemini TTS (ada kuota gratis, tanpa kartu kredit):

1. Buat kunci di https://aistudio.google.com/apikey, isi `GEMINI_API_KEY=` di `.env.local`.
2. Buat suara narator sekali saja: `node scripts/buat-suara-narator.mjs` → salin `GEMINI_VOICE_ID=...` ke `.env.local`.
   Suara ini dibuat dari **deskripsi** (Voice design), bukan tiruan suara orang sungguhan.

Tanpa kunci, video tetap jadi tetapi tanpa suara. Kuota gratis dihitung **per model: 3 permintaan/menit dan 10/hari**. Karena itu seluruh naskah satu video
direkam dalam satu permintaan lalu dipotong per adegan, naskah yang sama tidak direkam ulang, dan bila kuota
Flash-Lite TTS habis otomatis pindah ke Flash TTS (suaranya sama) → ± 20 video bersuara per hari. Reset pukul 15.00 WIB.
Untuk hemat kuota saat pengembangan, isi `GEMINI_TTS_MODE=live` di `.env.local` agar memakai Gemini Live API (unlimited, suara bawaan `Fenrir`); ubah kembali ke `tts` (atau hapus barisnya) untuk memakai suara narator iklan `GEMINI_VOICE_ID`. Di kuota gratis Google boleh
memakai teks yang dikirim untuk melatih model — pakai data contoh, bukan data klien.

## Alur demo (± 3 menit)

1. Tempel info perumahan apa adanya (atau pakai teks contoh) + unggah gambar (foto rumah, denah, logo developer) →
   **Baca dengan AI**. AI memilah datanya (harga mulai, booking fee, DP, promo, tipe, tempat terdekat, warna logo) dan
   menebak jenis tiap gambar. Sales **mengecek & membetulkan** hasilnya (angka di brosur mengikat secara hukum), lalu
   **Kirim ke kantor**. Desainer Grafis menulis brief + teks iklan dengan AI (± 15 detik), lalu membuat 2 pilihan
   desain brosur (4 pola × 7 warna, huruf 3D). Brosur jadi gambar siap
   posting (PNG 1080×1350, tombol **Unduh brosur**). Sales memilih satu desain di panel **Hasil Kerja**, lalu
   **Setujui** (atau **Tolak & revisi** dengan catatan).
   Opsional di form: **Video Mentah** (unggah klip dari HP, boleh banyak; tanpa unggahan dipakai klip contoh) dan
   **Link Google Maps** (untuk pin lokasi di video).
2. Setelah brosur disetujui, Editor Video menyusun video mengikuti brosur tersebut. Video bisa diputar di tab
   **Video Promosi** (± 20–40 detik kemudian), lalu disetujui terpisah.
3. Brosur & video disetujui → 4 pembeli simulasi mulai chat, CS membalas.
4. Di halaman **Calon Pembeli**, klik **Chat baru** untuk mengetik pesan sebagai pembeli; balas sebagai Bos bila
   lead bertanda "Perlu Bos".
5. Kualifikasi memberi label → notifikasi lead Prioritas.
6. Manajer menyusun laporan harian (lihat bagian di bawah).
7. Tombol **Reset demo** mengosongkan kantor untuk demo berikutnya.

Catatan: pesan 4 pembeli simulasi berskrip agar demo konsisten; balasan CS, label, dan laporan Manajer dibuat AI.
Data disimpan di memori server — hilang saat server dimatikan.

## Follow-up otomatis

Agen CS menindaklanjuti calon pembeli yang tidak membalas: lead **Prioritas** setelah 1 hari, **Potensial** setelah 3 hari
(maks. 2 kali; lead Kurang Cocok tidak dihubungi). Lead Prioritas yang menunggu Bos tidak di-follow-up AI, tetapi Bos diingatkan.
Pembeli yang membalas "stop" tidak dihubungi lagi. Saat demo, klik **+3 hari** di halaman Calon Pembeli.

Untuk chat WhatsApp sungguhan, aturan Meta berlaku: dalam 24 jam sejak pesan terakhir pembeli AI boleh menulis bebas;
lewat dari itu hanya **template** yang sudah disetujui (`WHATSAPP_FOLLOWUP_TEMPLATE`, kategori Marketing, berbayar per pesan).
Contoh isi template: `Halo {{1}}, masih tertarik dengan {{2}}? Kami bisa bantu hitung cicilan atau atur jadwal survei.`

## Laporan harian Agen Manajer

Agen Manajer merangkum semua chat untuk sales: kondisi lead (Prioritas/Potensial/Kurang Cocok/Baru Masuk), **siapa yang perlu dihubungi hari ini**
beserta tindakannya, dan pertanyaan yang paling sering muncul. Laporan dibuat otomatis setiap hari pukul 08.00 dan setelah simulasi chat selesai,
bisa diperbarui lewat tab **Laporan Manajer** di panel Hasil Kerja, tombol **Minta laporan sekarang** di chat Agen Manajer,
atau dengan mengetik `/laporan` ke bot dari akun sales. Di dashboard, laporan hanya terbuka untuk akun Pro.
Bila Telegram sales tersambung, laporan juga dikirim ke sana.

## Telegram (demo chat dari HP)

Cara paling cepat agar juri bisa mencoba Agen CS dari HP-nya sendiri. Gratis, resmi, dan tidak perlu ngrok
(bot membaca pesan dengan long polling).
1. Di Telegram buka **@BotFather** (centang biru) → `/newbot` → salin token ke `TELEGRAM_BOT_TOKEN` di `.env.local`.
2. Isi `TELEGRAM_SALES` dengan username Telegram sales (tanpa @), lalu jalankan ulang `npm run dev` dan buka dashboard.
3. Dari akun sales, kirim `/start` ke bot → notifikasi lead Prioritas & chat yang perlu dibalas masuk ke akun ini.
   **Reply** notifikasi untuk membalas pembeli; balasan dikirim lewat bot.
4. Klik badge **Telegram · QR** di dashboard → tampilkan QR ke juri. Chat mereka muncul di panel Calon Pembeli
   dengan label Telegram dan dibalas Agen CS.

Akun sales tidak bisa sekaligus berperan sebagai pembeli; pakai akun/HP lain untuk mencoba sisi pembeli.
Di produk nyata jalurnya diganti WhatsApp Business (Cloud API) di bawah; agen tidak berubah.

## Integrasi Meta (WhatsApp & iklan)

Tanpa kredensial, semua tetap simulasi. Isi bagian Meta di `.env.local` (lihat `.env.example`), lalu jalankan ulang server.

**WhatsApp Cloud API**
1. Meta for Developers → buat app (Business) → tambahkan produk WhatsApp. Catat Phone number ID, tambahkan nomor
   penerima tes (maks. 5), buat token system user.
2. Buka server ke internet, mis. `ngrok http 3000`, dan isi `OFFICE_PASSWORD` agar dashboard tidak terbuka untuk umum.
3. WhatsApp → Configuration → Callback URL `https://<domain>/api/whatsapp/webhook`, Verify token = `WHATSAPP_VERIFY_TOKEN`,
   lalu subscribe field **messages**.
4. Isi listing di dashboard, kirim WA ke nomor bisnis → muncul di panel Calon Pembeli dengan label WhatsApp.
   Balasan Agen CS dan Bos ikut terkirim ke WhatsApp.

**Meta Ads (Click-to-WhatsApp)**
1. Siapkan akun iklan, Halaman Facebook yang sudah terhubung ke nomor WhatsApp bisnis, dan token dengan izin
   `ads_management`, `pages_manage_ads`, `pages_read_engagement`.
2. Saat Bos menyetujui brosur, Desainer mengunggahnya ke Meta: 1 kampanye + 1 ad set (area kota listing + 25 km) +
   1 iklan per variasi teks, **semuanya PAUSED**. Bos lalu mendapat kartu "Iklan Meta siap tayang"; baru setelah disetujui
   iklan aktif (melewati review Meta) dan anggaran terpakai. Brosur versi baru → iklan baru, versi lama dijeda.
3. Iklan dibuat tanpa Special Ad Category karena ditujukan ke Indonesia; bila menargetkan AS, Kanada, atau Eropa wajib `HOUSING`.

Video promosi belum ikut diunggah (masih diputar di browser lewat Remotion); iklan memakai gambar brosur.

## Struktur singkat

- `src/lib/ai/` — adaptor AI (bisa diganti penyedia lain); `tts.ts` + `split-voice.ts` untuk VO narator (rekam sekali, potong per adegan di jeda terdekat)
- `src/lib/office/` — agen, mesin alur kerja, simulator pembeli, penyimpanan + siaran SSE
- `src/lib/office/brochure-image.tsx` — desain brosur gaya iklan developer (gambar dibuat dengan `next/og`, font Plus Jakarta Sans + DM Serif Display untuk nama proyek di `public/fonts`, lisensi OFL — Plus Jakarta Sans dipakai juga oleh video). Nama kantor & nomor WhatsApp diatur di `AGENCY` pada `src/lib/office/sample.ts` (nomor demo fiktif).
- `src/lib/office/video-plan.ts` — merapikan rancangan Editor Video (nomor klip, durasi, urutan adegan) agar video selalu valid
- `src/lib/office/map-image.tsx` — peta adegan lokasi: koordinat dari Nominatim, gambar dari tile OpenStreetMap (disusun jadi 1080×1920, di-cache di memori, atribusi © OpenStreetMap tampil di video). Bila internet/OSM gagal, adegan lokasi otomatis memakai infografis.
- `src/remotion/` — komposisi video promosi (Remotion + `@remotion/transitions`): teks muncul per kata, harga menghitung naik, zoom pelan pada klip, zoom peta + pin, tombol WhatsApp berdenyut, subtitle dari naskah VO (`subtitles.ts`: angka diucapkan → angka tertulis, di luar 35% bawah layar yang tertutup tombol Reels/TikTok). Pemakaian gratis untuk perorangan / tim kecil, lihat remotion.dev/license.
- `public/listing/klip/` — klip contoh dari Pexels (`SUMBER.txt`); `strip/` berisi 3 cuplikan per klip yang dilihat AI
- `src/lib/office/uploads.tsx` + `src/components/office/ClipUploader.tsx` — unggah video mentah: dikirim per potongan 8 MB (Next 16 memotong diam-diam body > 10 MB bila ada `proxy.ts`), lalu dikonversi ffmpeg bawaan Remotion jadi MP4 720×1280 tanpa suara + 3 cuplikan untuk AI. Disimpan di folder temp sistem (`ai-office-uploads`), bukan permanen.
- `src/lib/office/maps-link.ts` — membaca link Google Maps: koordinat di link (`!3d…!4d…`, `@lat,lng`, `?q=`) = titik persis. Link pendek dari HP (`maps.app.goo.gl`) sering tanpa koordinat → nama tempat dicari di Nominatim (perkiraan). Untuk titik persis: tekan lama lokasi di Google Maps, salin koordinatnya.
- `scripts/render-video.mjs` + `src/lib/office/video-render.ts` — tombol **Buat file MP4** di tab Video: aset disalin ke folder sementara lalu dirender jadi MP4 1080×1920 (H.264 + AAC) di proses terpisah. Render pertama mengunduh Chrome Headless Shell (± 130 MB, sekali saja); video 40 detik ± 4–5 menit.
- `public/musik/` — backsound berlisensi CC0 1.0 Public Domain dari OpenGameArt (`SUMBER.txt`). Pilihan default di `DEFAULT_MUSIC` pada `src/lib/office/sample.ts`; musik otomatis mengecil saat narator bicara.
- `src/app/api/office/` — API: aksi, stream realtime, gambar brosur, foto unggahan
- `src/components/office/` — tampilan kantor

