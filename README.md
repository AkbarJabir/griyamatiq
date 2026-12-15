<p align="center">
  <img src="logo_griyamatiq/griyamatiq.png" alt="Griyamatiq" width="160">
</p>

# Griyamatiq — Kantor Virtual AI untuk Agen Properti

Griyamatiq adalah kantor virtual berisi 5 agen AI yang membantu agen properti:

| Agen | Tugas |
|---|---|
| Desainer Grafis | Menulis brief, teks iklan, dan membuat brosur |
| Editor Video | Menyusun video promosi dan naskah narator setelah brosur disetujui |
| CS | Membalas chat calon pembeli |
| Kualifikasi | Memberi label lead: Prioritas / Potensial / Kurang Cocok / Baru Masuk |
| Manajer | Membuat laporan harian: pembeli yang perlu dihubungi dan pertanyaan yang sering muncul |

Semua materi pemasaran tetap harus disetujui manusia (Bos) sebelum dipakai.

## Yang perlu disiapkan

| Kebutuhan | Wajib? | Keterangan |
|---|---|---|
| [Node.js](https://nodejs.org) versi 20 atau lebih baru | Wajib | Untuk menjalankan aplikasi |
| Akun GitHub dengan akses [GitHub Copilot](https://github.com/features/copilot) | Wajib | Otak para agen AI (Copilot SDK). Tidak perlu API key, cukup login |
| Kunci Gemini dari [Google AI Studio](https://aistudio.google.com/apikey) | Opsional | Untuk suara narator video. Tanpa kunci, video tetap jadi tetapi tanpa suara |
| Bot Telegram / WhatsApp / Meta Ads | Opsional | Tanpa ini, chat pembeli dan iklan berjalan sebagai simulasi |

## Cara mencoba

1. **Unduh kode**

   ```bash
   git clone https://github.com/AkbarJabir/griyamatiq.git
   cd griyamatiq/app
   npm install
   ```

2. **Buat file pengaturan** dari contoh yang sudah ada:

   ```bash
   copy .env.example .env.local     # Windows
   cp .env.example .env.local       # macOS / Linux
   ```

   Bila punya kunci Gemini, isi `GEMINI_API_KEY=` di `.env.local`. Bagian lain boleh dibiarkan kosong.

3. **Login GitHub Copilot** (sekali saja per laptop):

   ```bash
   npx @github/copilot login
   ```

   Buka link yang muncul di browser dan masukkan kodenya.

4. **Jalankan aplikasi**

   ```bash
   npm run dev
   ```

   Buka http://localhost:3000, lalu masuk dengan akun demo:

   | Akun | Email | Sandi | Yang terbuka |
   |---|---|---|---|
   | Pro | `pro@griyamatiq.demo` | `demo123` | Semua agen |
   | Gratis | `gratis@griyamatiq.demo` | `demo123` | Hanya Desainer Grafis (brosur) |

## Penting: jaga kerahasiaan kunci

- File `.env.local` berisi kunci pribadi Anda dan **sudah otomatis tidak ikut ter-upload** ke GitHub. Jangan mengubah aturan ini.
- Pemakaian AI memotong kuota akun Copilot dan Gemini **milik Anda sendiri**.
- Akun login demo hanya untuk mencoba di laptop sendiri. Bila aplikasi dibuka ke internet (misalnya lewat ngrok atau hosting), **wajib isi `OFFICE_PASSWORD=` di `.env.local`** agar aplikasi terkunci sandi dan kuota AI Anda tidak dipakai orang lain.
- Di kuota gratis Gemini, Google boleh memakai teks yang dikirim untuk melatih model. Pakai data contoh, bukan data klien asli.

## Dokumentasi lengkap

- [app/README.md](app/README.md): alur demo, cara kerja tiap agen, serta integrasi Telegram, WhatsApp, dan Meta Ads

## Lisensi

- **Kode sumber Griyamatiq:** Dilisensikan di bawah [MIT License](LICENSE) (`Copyright (c) 2026 Akbar`).
- **Remotion (komponen render video):** Menggunakan [Remotion License](https://remotion.dev/license) — gratis untuk individu dan perusahaan/organisasi hingga maksimal 3 orang. Organisasi dengan lebih dari 3 orang wajib memiliki *Remotion Company License*.
- **Aset contoh & 3D:** Model 3D kantor (CC0 Kenney), musik latar (CC0 1.0 OpenGameArt), serta foto/klip properti contoh (Pexels) tunduk pada lisensi masing-masing yang tercatat di file `LICENSE.txt` dan `SUMBER.txt` di dalam `app/public/`.
