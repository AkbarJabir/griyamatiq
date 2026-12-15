"use client";

import { AlertTriangle, ArrowLeft, Check, ImagePlus, Loader2, MapPin, Plus, Send, Sparkles, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { sampleInfoText, samplePhotos } from "@/lib/office/sample";
import { IMAGE_KINDS, type ImageKind, type ListingDraft, type ListingImage, type ListingInput } from "@/lib/office/types";
import { ClipUploader } from "./ClipUploader";

const MAX_SIDE = 1280;
const MAX_IMAGES = 8;
const DEFAULT_BRAND = "#0f766e";

/** Perkecil gambar di browser sebelum dikirim. PNG tetap PNG agar latar transparan logo tidak jadi hitam. */
function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(file.type === "image/png" ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Gambar "${file.name}" tidak bisa dibaca.`));
    };
    img.src = url;
  });
}

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[13px] text-slate-900 placeholder:text-slate-400 transition focus:border-brand-600 focus:ring-2 focus:ring-brand-100 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-400 dark:focus:ring-brand-900";
const missingClass = "!border-amber-500 dark:!border-amber-500";
const hintClass = "mt-1 block text-[11px] font-normal";

function Field({
  label,
  children,
  wide,
  required,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
  required?: boolean;
}) {
  return (
    <label className={`block text-xs font-medium text-slate-600 dark:text-slate-300 ${wide ? "col-span-2" : ""}`}>
      <span className="mb-1 block">
        {label}
        {required && <span className="ml-0.5 text-amber-600 dark:text-amber-400">*</span>}
      </span>
      {children}
    </label>
  );
}

function Section({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="col-span-2 mt-3 border-t border-slate-100 pt-3 first:mt-0 first:border-0 first:pt-0 dark:border-slate-800">
      <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{title}</div>
      {hint && <div className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  );
}

/** Angka rupiah diisi dalam juta (5 → Rp 5.000.000). Kosong = tidak ditampilkan di brosur. */
function MoneyField({ label, value, onChange }: { label: string; value?: number; onChange: (v?: number) => void }) {
  return (
    <Field label={label}>
      <input
        className={inputClass}
        type="number"
        min={0}
        step={0.1}
        value={value === undefined ? "" : value / 1_000_000}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Math.round(Number(e.target.value) * 1_000_000))}
      />
    </Field>
  );
}

function Steps({ step }: { step: 1 | 2 }) {
  const items = ["Tempel info", "Periksa data"];
  return (
    <ol className="mb-4 flex items-center gap-2 text-xs">
      {items.map((label, i) => {
        const n = (i + 1) as 1 | 2;
        const done = n < step;
        const current = n === step;
        return (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && <span className="h-px w-6 bg-slate-200 dark:bg-slate-700" />}
            <span
              className={`grid size-5 place-items-center rounded-full text-[11px] font-semibold ${
                current
                  ? "bg-brand-700 text-white dark:bg-brand-500 dark:text-white"
                  : done
                    ? "bg-brand-700 text-white dark:bg-brand-600"
                    : "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
              }`}
            >
              {done ? <Check className="size-3" /> : n}
            </span>
            <span className={current ? "font-medium text-slate-900 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Thumb({ src, alt, sizes }: { src: string; alt: string; sizes: string }) {
  return src.startsWith("data:") ? (
    // eslint-disable-next-line @next/next/no-img-element -- pratinjau data URL lokal
    <img src={src} alt={alt} className="size-full object-cover" />
  ) : (
    <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
  );
}

const primaryButton =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 text-[13px] font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-600";

const emptyListing = (images: ListingImage[]): ListingInput => ({
  title: "",
  location: "",
  price: undefined,
  landArea: 0,
  buildingArea: 0,
  bedrooms: 0,
  bathrooms: 0,
  certificate: "SHM",
  kpr: false,
  notes: "",
  images,
});

/** Hasil bacaan AI → isian form. Angka yang tidak terbaca dibiarkan kosong/0 agar sales mengisinya sendiri. */
function fromDraft(draft: ListingDraft, images: ListingImage[]): ListingInput {
  const { imageKinds, promo, ...data } = draft;
  const defined = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== null));
  return {
    ...emptyListing(images.map((img, i) => ({ ...img, kind: imageKinds[i] ?? img.kind }))),
    ...defined,
    promo: promo?.text ? { text: promo.text, terms: promo.terms ?? "", until: promo.until ?? "" } : undefined,
  };
}

export function ListingForm({ onSubmit }: { onSubmit: (listing: ListingInput) => Promise<void> }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [info, setInfo] = useState(sampleInfoText);
  const [images, setImages] = useState<ListingImage[]>([{ src: samplePhotos[0], kind: "foto" }]);
  const [reading, setReading] = useState(false);
  const [form, setForm] = useState<ListingInput>(emptyListing([]));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const [clipIds, setClipIds] = useState<string[]>([]);
  const [clipsBusy, setClipsBusy] = useState(false);
  const [maps, setMaps] = useState<{ status: "kosong" | "cek" | "ok" | "gagal"; error?: string; exact?: boolean }>({ status: "kosong" });

  const set = <K extends keyof ListingInput>(key: K, value: ListingInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setInt = (key: "landArea" | "buildingArea" | "bedrooms" | "bathrooms") => (e: ChangeEvent<HTMLInputElement>) =>
    set(key, e.target.value === "" ? 0 : Number(e.target.value));
  const onClips = useCallback((ids: string[]) => setClipIds(ids), []);

  async function addFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])].slice(0, MAX_IMAGES - images.length);
    e.target.value = "";
    try {
      setError(undefined);
      const added = await Promise.all(files.map(async (file) => ({ src: await resizeImage(file), kind: "foto" as ImageKind })));
      setImages((list) => [...list, ...added].slice(0, MAX_IMAGES));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function readInfo() {
    setReading(true);
    setError(undefined);
    try {
      const res = await fetch("/api/office/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ info, images: images.map((img) => img.src) }),
      });
      const data = (await res.json()) as { ok: boolean; draft?: ListingDraft; error?: string };
      if (!data.ok || !data.draft) throw new Error(data.error ?? "AI gagal membaca info.");
      setForm((f) => ({ ...fromDraft(data.draft!, images), mapsUrl: f.mapsUrl, geo: f.geo }));
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setReading(false);
    }
  }

  async function checkMaps(url: string) {
    if (!url.trim()) return setMaps({ status: "kosong" });
    setMaps({ status: "cek" });
    try {
      const res = await fetch("/api/office/maps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json()) as { ok: boolean; lat?: number; lon?: number; exact?: boolean; error?: string };
      if (!data.ok || data.lat === undefined || data.lon === undefined) throw new Error(data.error ?? "Link tidak terbaca.");
      setForm((f) => ({ ...f, geo: { lat: data.lat!, lon: data.lon! } }));
      setMaps({ status: "ok", exact: data.exact });
    } catch (err) {
      setMaps({ status: "gagal", error: err instanceof Error ? err.message : String(err) });
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      // Promo tanpa teks dianggap tidak ada; server menolak promo yang syarat/tanggalnya kosong.
      await onSubmit({ ...form, salesText: info.trim() || undefined, clipIds, promo: form.promo?.text.trim() ? form.promo : undefined });
    } finally {
      setSending(false);
    }
  }

  const setKind = (index: number, kind: ImageKind) =>
    set(
      "images",
      form.images.map((img, i) => (i === index ? { ...img, kind } : img)),
    );
  const nearby = form.nearby ?? [];
  const setNearby = (list: typeof nearby) => set("nearby", list);
  const missing = !form.title || !form.location;
  const noPhoto = !form.images.some((img) => img.kind === "foto");

  if (step === 1) {
    return (
      <div>
        <Steps step={1} />
        <p className="mb-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Tempel info perumahan apa adanya (dari WhatsApp, brosur lama, dll.) dan unggah gambarnya. AI akan memilah datanya, lalu Anda
          periksa sebelum brosur dibuat.
        </p>

        <Field label="Info perumahan" wide>
          <textarea
            className={`${inputClass} resize-y leading-relaxed`}
            rows={8}
            maxLength={3000}
            value={info}
            onChange={(e) => setInfo(e.target.value)}
          />
          <span className={`${hintClass} text-right text-slate-400 tabular-nums dark:text-slate-500`}>{info.length}/3000</span>
        </Field>

        <div className="mt-3">
          <div className="mb-1.5 flex items-baseline justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">Gambar</span>
            <span className="text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
              Foto rumah, denah, logo · {images.length}/{MAX_IMAGES}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {images.map((img, i) => (
              <div
                key={i}
                className="group relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
              >
                <Thumb src={img.src} alt={`Gambar ${i + 1}`} sizes="96px" />
                <button
                  type="button"
                  aria-label={`Hapus gambar ${i + 1}`}
                  title="Hapus"
                  onClick={() => setImages((list) => list.filter((_, j) => j !== i))}
                  className="absolute top-1 right-1 grid size-6 cursor-pointer place-items-center rounded-md bg-slate-900 text-white transition hover:bg-slate-700"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {images.length < MAX_IMAGES && (
              <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-[11px] font-medium text-slate-500 transition hover:border-brand-500 hover:bg-slate-50 hover:text-brand-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-brand-400 dark:hover:bg-slate-800 dark:hover:text-brand-300">
                <ImagePlus className="size-4" />
                Tambah
                <input type="file" accept="image/jpeg,image/png" multiple className="hidden" onChange={addFiles} />
              </label>
            )}
          </div>
        </div>

        {error && (
          <p className="mt-3 flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400">
            <AlertTriangle className="mt-px size-3.5 shrink-0" />
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => void readInfo()}
          disabled={reading || !info.trim()}
          className={`mt-4 w-full ${primaryButton}`}
        >
          {reading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {reading ? "AI sedang membaca…" : "Baca dengan AI"}
        </button>
      </div>
    );
  }

  const submitLabel = sending
    ? "Mengirim…"
    : clipsBusy
      ? "Menunggu video diunggah…"
      : missing
        ? "Lengkapi kolom bertanda *"
        : noPhoto
          ? "Tandai minimal 1 foto rumah"
          : "Kirim ke kantor";

  return (
    <form onSubmit={submit}>
      <Steps step={2} />
      <div className="mb-4 flex items-start gap-2 rounded-lg border border-l-4 border-slate-200 border-l-amber-500 bg-white px-3 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:border-l-amber-500 dark:bg-slate-800 dark:text-slate-200">
        <AlertTriangle className="mt-px size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>
          Periksa hasil bacaan AI. Isi brosur mengikat secara hukum, jadi pastikan angkanya benar. Kolom kosong tidak ditampilkan di brosur.
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-2.5 gap-y-3">
        <Section title="Proyek" />
        <Field label="Nama perumahan" wide required>
          <input
            className={`${inputClass} ${!form.title ? missingClass : ""}`}
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
          />
        </Field>
        <Field label="Developer">
          <input className={inputClass} value={form.developer ?? ""} onChange={(e) => set("developer", e.target.value || undefined)} />
        </Field>
        <Field label="Lokasi" required>
          <input
            className={`${inputClass} ${!form.location ? missingClass : ""}`}
            value={form.location}
            onChange={(e) => set("location", e.target.value)}
          />
        </Field>
        <Field label="Kalimat jualan (judul brosur)" wide>
          <input
            className={inputClass}
            placeholder="mis. Lebih luas, lebih nyaman, tetap ringan di kantong"
            maxLength={90}
            value={form.tagline ?? ""}
            onChange={(e) => set("tagline", e.target.value || undefined)}
          />
        </Field>

        <Section title="Kontak di brosur" hint="Kosongkan untuk memakai kontak kantor." />
        <Field label="Nama sales">
          <input
            className={inputClass}
            maxLength={40}
            value={form.contactName ?? ""}
            onChange={(e) => set("contactName", e.target.value || undefined)}
          />
        </Field>
        <Field label="Nomor WhatsApp">
          <input
            className={inputClass}
            inputMode="tel"
            placeholder="08xxxxxxxxxx"
            value={form.contactPhone ?? ""}
            onChange={(e) => set("contactPhone", e.target.value.replace(/[^\d+]/g, "") || undefined)}
          />
        </Field>

        <Section title="Harga & penawaran" hint="Semua angka dalam juta rupiah, mis. 850 = Rp 850 juta." />
        <MoneyField label="Harga mulai" value={form.price} onChange={(v) => set("price", v)} />
        <MoneyField label="Harga normal (dicoret)" value={form.originalPrice} onChange={(v) => set("originalPrice", v)} />
        <MoneyField label="Booking fee / UTJ" value={form.bookingFee} onChange={(v) => set("bookingFee", v)} />
        <MoneyField label="DP (0 = DP 0)" value={form.downPayment} onChange={(v) => set("downPayment", v)} />
        <MoneyField label="Estimasi angsuran/bulan" value={form.monthlyInstallment} onChange={(v) => set("monthlyInstallment", v)} />
        <Field label="Tenor (tahun)">
          <input
            className={inputClass}
            type="number"
            min={1}
            max={40}
            value={form.installmentYears ?? ""}
            onChange={(e) => set("installmentYears", e.target.value ? Number(e.target.value) : undefined)}
          />
        </Field>
        <label className="col-span-2 flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 px-3 py-2.5 text-xs text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
          <input
            type="checkbox"
            checked={form.kpr}
            onChange={(e) => set("kpr", e.target.checked)}
            className="mt-0.5 size-3.5 accent-brand-700 dark:accent-brand-400"
          />
          <span>
            <span className="font-medium">Bisa KPR</span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">Angsuran hanya tampil di brosur bila dicentang.</span>
          </span>
        </label>

        <Section title="Promo" hint="Syarat kosong akan ditulis “S&K berlaku”." />
        <Field label="Teks promo" wide>
          <input
            className={inputClass}
            placeholder="mis. Free biaya KPR"
            maxLength={40}
            value={form.promo?.text ?? ""}
            onChange={(e) => set("promo", { text: e.target.value, terms: form.promo?.terms ?? "", until: form.promo?.until ?? "" })}
          />
        </Field>
        <Field label="Syarat promo">
          <input
            className={inputClass}
            maxLength={120}
            value={form.promo?.terms ?? ""}
            onChange={(e) => set("promo", { text: form.promo?.text ?? "", terms: e.target.value, until: form.promo?.until ?? "" })}
          />
        </Field>
        <Field label="Berlaku sampai">
          <input
            className={`${inputClass} dark:[color-scheme:dark]`}
            type="date"
            value={form.promo?.until ?? ""}
            onChange={(e) => set("promo", { text: form.promo?.text ?? "", terms: form.promo?.terms ?? "", until: e.target.value })}
          />
        </Field>

        <Section title="Unit" />
        <Field label="Nama tipe (mis. Cendana)">
          <input
            className={inputClass}
            maxLength={30}
            value={form.unitName ?? ""}
            onChange={(e) => set("unitName", e.target.value || undefined)}
          />
        </Field>
        <Field label="Tipe (mis. 45/90)">
          <input className={inputClass} value={form.unitType ?? ""} onChange={(e) => set("unitType", e.target.value || undefined)} />
        </Field>
        <Field label="Luas bangunan (m²)">
          <input className={inputClass} type="number" min={1} value={form.buildingArea || ""} onChange={setInt("buildingArea")} />
        </Field>
        <Field label="Luas tanah (m²)">
          <input className={inputClass} type="number" min={1} value={form.landArea || ""} onChange={setInt("landArea")} />
        </Field>
        <Field label="Kamar tidur">
          <input className={inputClass} type="number" min={0} value={form.bedrooms || ""} onChange={setInt("bedrooms")} />
        </Field>
        <Field label="Kamar mandi">
          <input className={inputClass} type="number" min={0} value={form.bathrooms || ""} onChange={setInt("bathrooms")} />
        </Field>
        <Field label="Sertifikat">
          <select className={inputClass} value={form.certificate} onChange={(e) => set("certificate", e.target.value)}>
            {["SHM", "HGB", "SHGB", "Girik"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>

        <Section title="Tempat terdekat" hint="Maksimal 3, ditulis dalam menit perjalanan." />
        {nearby.map((n, i) => (
          <div key={i} className="col-span-2 flex items-center gap-2">
            <input
              className={inputClass}
              placeholder="Nama tempat"
              aria-label={`Tempat terdekat ${i + 1}`}
              maxLength={24}
              value={n.place}
              onChange={(e) => setNearby(nearby.map((m, j) => (j === i ? { ...m, place: e.target.value } : m)))}
            />
            <div className="relative w-28 shrink-0">
              <input
                className={`${inputClass} pr-12`}
                type="number"
                min={1}
                aria-label={`Menit ke tempat ${i + 1}`}
                value={n.minutes || ""}
                onChange={(e) => setNearby(nearby.map((m, j) => (j === i ? { ...m, minutes: Number(e.target.value) } : m)))}
              />
              <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] text-slate-400 dark:text-slate-500">
                menit
              </span>
            </div>
            <button
              type="button"
              aria-label={`Hapus tempat ${i + 1}`}
              onClick={() => setNearby(nearby.filter((_, j) => j !== i))}
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-red-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-red-400"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
        {nearby.length < 3 && (
          <button
            type="button"
            onClick={() => setNearby([...nearby, { place: "", minutes: 0 }])}
            className="col-span-2 inline-flex h-8 cursor-pointer items-center gap-1.5 justify-self-start rounded-md px-2 text-xs font-medium text-brand-700 transition hover:bg-slate-100 dark:text-brand-400 dark:hover:bg-slate-800"
          >
            <Plus className="size-3.5" />
            Tambah tempat
          </button>
        )}

        <Section title="Lainnya" />
        <Field label="Catatan (fasilitas, akses, lingkungan)" wide>
          <textarea className={inputClass} rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
        <Field label="Warna brosur">
          <span className="flex h-[38px] items-center gap-2 rounded-lg border border-slate-200 px-1.5 dark:border-slate-700">
            <input
              type="color"
              aria-label="Warna brosur"
              className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
              value={form.brandColor ?? DEFAULT_BRAND}
              onChange={(e) => set("brandColor", e.target.value)}
            />
            <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
              {form.brandColor ? "Dari logo / pilihan Anda" : "Warna bawaan"}
            </span>
          </span>
        </Field>
        <Field label="Link Google Maps">
          <input
            className={inputClass}
            placeholder="https://maps.app.goo.gl/…"
            value={form.mapsUrl ?? ""}
            onChange={(e) => {
              setForm((f) => ({ ...f, mapsUrl: e.target.value, geo: undefined }));
              setMaps({ status: "kosong" });
            }}
            onBlur={(e) => void checkMaps(e.target.value)}
          />
          {maps.status === "cek" && (
            <span className={`${hintClass} flex items-center gap-1 text-slate-500 dark:text-slate-400`}>
              <Loader2 className="size-3 animate-spin" />
              Membaca link…
            </span>
          )}
          {maps.status === "ok" && form.geo && (
            <span
              className={`${hintClass} flex items-center gap-1 ${
                maps.exact ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"
              }`}
            >
              <MapPin className="size-3" />
              {maps.exact ? "Titik persis" : "Perkiraan"}: {form.geo.lat.toFixed(4)}, {form.geo.lon.toFixed(4)}
            </span>
          )}
          {maps.status === "gagal" && <span className={`${hintClass} text-red-600 dark:text-red-400`}>{maps.error}</span>}
        </Field>
      </div>

      <div className="mt-6 border-t border-slate-100 pt-3 dark:border-slate-800">
        <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">Jenis gambar</div>
        <div className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">Tebakan AI, betulkan bila salah.</div>
        <div className="grid grid-cols-4 gap-2">
          {form.images.map((img, i) => (
            <div key={i}>
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                <Thumb src={img.src} alt={`Gambar ${i + 1}`} sizes="96px" />
              </div>
              <select
                aria-label={`Jenis gambar ${i + 1}`}
                className={`${inputClass} mt-1 px-1.5! py-1! text-[11px]!`}
                value={img.kind}
                onChange={(e) => setKind(i, e.target.value as ImageKind)}
              >
                {IMAGE_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        {noPhoto && (
          <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">Minimal 1 gambar harus berjenis Foto rumah.</p>
        )}
      </div>

      <div className="mt-6 border-t border-slate-100 pt-3 dark:border-slate-800">
        <ClipUploader onChange={onClips} onBusyChange={setClipsBusy} />
      </div>

      <div className="sticky bottom-0 -mx-5 mt-5 -mb-5 flex gap-2 rounded-b-2xl border-t border-slate-100 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setStep(1)}
          className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 text-[13px] font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="size-4" />
          Kembali
        </button>
        <button
          type="submit"
          disabled={sending || clipsBusy || maps.status === "cek" || missing || noPhoto}
          className={`flex-1 ${primaryButton}`}
        >
          {sending || clipsBusy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
