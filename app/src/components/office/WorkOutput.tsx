"use client";

import {
  BarChart3,
  Check,
  Clapperboard,
  Copy,
  Crown,
  Download,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  Palette,
  Phone,
  RefreshCw,
  Send,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import type { DemoPlan } from "@/lib/office/demo-auth";
import {
  BROCHURE_LAYOUTS,
  BROCHURE_PALETTES,
  CAPTION_STYLES,
  LEAD_LABEL_TEXT,
  type Approval,
  type Brochure,
  type CreativeBrief,
  type LeadLabel,
  type Listing,
  type ListingInput,
  type PromoVideoState,
  type SalesReport,
} from "@/lib/office/types";
import { planSeconds } from "@/remotion/types";
import { ApprovalCard } from "./AgentRoom";
import { ListingForm } from "./ListingForm";
import { VideoPreview } from "./VideoPreview";

export type WorkTab = "brosur" | "video" | "laporan";

function Photo({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="relative h-48">
      <Image
        src={src}
        alt={alt}
        fill
        sizes="(min-width: 1024px) 33vw, 100vw"
        className="object-cover"
        // Foto unggahan disajikan dari API, tidak perlu dioptimasi ulang.
        unoptimized={src.startsWith("/api/")}
        priority
      />
    </div>
  );
}

const primaryButton =
  "inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-600";

function SectionLabel({ icon, children, aside }: { icon?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        {icon}
        {children}
      </span>
      {aside}
    </div>
  );
}

/** Gambar brosur dibuat server saat diminta (bisa ±8 detik), jadi tampilkan penanda sampai gambar siap. */
function BrochureImage({ src, alt }: { src: string; alt: string }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  return (
    <div className="relative">
      <Image
        src={src}
        alt={alt}
        width={1080}
        height={1350}
        unoptimized
        onLoad={() => setStatus("ready")}
        onError={() => setStatus("error")}
        className={`w-full transition-opacity duration-300 ${status === "ready" ? "opacity-100" : "opacity-0"}`}
      />
      {status !== "ready" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-100 px-3 text-center text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          {status === "loading" ? (
            <>
              <Loader2 className="size-5 animate-spin text-brand-600 dark:text-brand-400" />
              Menyiapkan gambar…
            </>
          ) : (
            "Gambar gagal dimuat. Muat ulang halaman."
          )}
        </div>
      )}
    </div>
  );
}

function AdItem({ index, label, text }: { index: number; label?: string; text: string }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  }

  return (
    <li className="flex gap-3 px-3 py-2.5">
      <span className="mt-px w-3 shrink-0 text-[11px] font-medium text-slate-400 tabular-nums dark:text-slate-500">
        {index + 1}
      </span>
      <div className="flex-1">
        {label && <p className="mb-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>}
        <p className="text-xs leading-relaxed whitespace-pre-line text-slate-700 dark:text-slate-300">{text}</p>
      </div>
      <button
        type="button"
        onClick={copy}
        title={copied ? "Disalin" : "Salin caption"}
        aria-label={copied ? "Caption disalin" : `Salin caption ${index + 1}`}
        className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        {copied ? <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="size-3.5" />}
      </button>
    </li>
  );
}

/** Kotak "sedang dikerjakan" untuk hasil yang belum jadi. */
function Working({ icon: Icon, tone, title, text }: { icon: LucideIcon; tone: string; title: string; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      <div className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}>
        <Icon className="size-4" />
      </div>
      <div className="flex-1">
        <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
          <Loader2 className="size-3.5 animate-spin text-brand-600 dark:text-brand-400" />
          <span>{title}</span>
        </div>
        <p className="mt-0.5 text-slate-500 dark:text-slate-400">{text}</p>
      </div>
    </div>
  );
}

function StatusLine({ label, draft }: { label: string; draft: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <span className="font-medium text-slate-900 dark:text-slate-100">{label}</span>
      <span
        className={`inline-flex items-center gap-1.5 ${
          draft ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"
        }`}
      >
        <span className={`size-1.5 rounded-full ${draft ? "bg-amber-500" : "bg-emerald-500"}`} />
        {draft ? "Menunggu persetujuan" : "Tayang"}
      </span>
    </span>
  );
}

function BriefCard({ brief }: { brief: CreativeBrief }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900">
      <div className="min-w-0">
        <div className="text-xs text-slate-500 dark:text-slate-400">Pesan utama · brief v{brief.version}</div>
        <p className="mt-0.5 text-[15px] leading-snug font-semibold text-slate-900 dark:text-slate-100">{brief.message}</p>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-1.5 border-t border-slate-100 pt-3 text-xs lg:shrink-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6 dark:border-slate-800">
        <div>
          <span className="block text-[11px] text-slate-400 dark:text-slate-500">Target pembeli</span>
          <span className="font-medium text-slate-700 dark:text-slate-200">{brief.target}</span>
        </div>
        <div>
          <span className="block text-[11px] text-slate-400 dark:text-slate-500">Ajakan utama</span>
          <span className="font-medium text-slate-700 dark:text-slate-200">{brief.cta}</span>
        </div>
      </div>
    </div>
  );
}

/** Bos menulis arahan revisi langsung ke Desainer. Di-reset otomatis saat brosur versi revisi datang (key = id brosur). */
function RevisionBox({ onRevise }: { onRevise: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState<string>();
  const [sending, setSending] = useState(false);

  async function send() {
    const message = text.trim();
    if (!message) return;
    setSending(true);
    if (await onRevise(message)) {
      setSent(message);
      setText("");
    }
    setSending(false);
  }

  if (sent) {
    return (
      <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin text-brand-600 dark:text-brand-400" />
        <div>
          <div className="font-medium text-slate-900 dark:text-slate-100">Desainer sedang merevisi</div>
          <p className="mt-0.5 text-slate-500 dark:text-slate-400">&ldquo;{sent}&rdquo;</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <SectionLabel>Minta revisi ke Desainer</SectionLabel>
      <div className="flex gap-2">
        <textarea
          rows={2}
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder="mis. Tonjolkan angsuran 1,8 juta, jangan pakai kata 'murah'"
          className="flex-1 resize-none rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-400"
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={sending || !text.trim()}
          title="Kirim (Enter)"
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 self-end rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-600"
        >
          {sending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
          Kirim
        </button>
      </div>
    </div>
  );
}

function BrochureTab({
  brochure,
  approval,
  onDecide,
  onChooseDesign,
  onRevise,
}: {
  brochure?: Brochure;
  approval?: Approval;
  onDecide?: (id: string, approved: boolean, feedback?: string) => void;
  onChooseDesign?: (option: number) => void;
  onRevise?: (text: string) => Promise<boolean>;
}) {
  if (!brochure) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <Working
          icon={Palette}
          tone="bg-brand-700 text-white dark:bg-brand-600 dark:text-white"
          title="Menyusun brosur…"
          text="Desainer Grafis sedang merender 2 pilihan desain brosur."
        />
      </div>
    );
  }

  const src = `/api/office/brochure?id=${brochure.id}`;
  const options = brochure.options ?? [];
  const multi = options.length > 1;
  const chosen = brochure.chosen ?? 0;
  const draft = brochure.status === "draft";
  const selectable = multi && draft && Boolean(onChooseDesign);
  const label = (i: number) => {
    const d = options[i];
    if (!d) return "";
    const layout = BROCHURE_LAYOUTS.find((l) => l.id === d.layout)?.label ?? d.layout;
    const color = BROCHURE_PALETTES.find((p) => p.id === d.palette)?.label ?? d.palette;
    return `${layout} · ${color}`;
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between gap-2">
          <StatusLine label={`Brosur v${brochure.version}`} draft={draft} />
          {selectable && <span className="text-xs text-slate-500 dark:text-slate-400">Klik desain untuk memilih</span>}
        </div>

        <div className={`grid gap-4 ${multi ? "grid-cols-1 sm:grid-cols-2" : "mx-auto max-w-sm grid-cols-1"}`}>
          {(options.length ? options : [undefined]).map((_, i) => {
            const active = i === chosen;
            const imgSrc = options.length ? `${src}&opt=${i}` : src;
            const image = <BrochureImage key={imgSrc} src={imgSrc} alt={`Brosur desain ${i + 1}: ${brochure.headline}`} />;
            return (
              <div key={i} className="flex flex-col gap-2">
                <div
                  className={`group relative overflow-hidden rounded-xl bg-slate-100 ring-2 transition dark:bg-slate-800 ${
                    multi && active ? "ring-brand-600 dark:ring-brand-400" : "ring-slate-200 dark:ring-slate-700"
                  }`}
                >
                  {selectable && !active ? (
                    <button
                      type="button"
                      onClick={() => onChooseDesign?.(i)}
                      aria-label={`Pilih desain ${i + 1}`}
                      className="block w-full cursor-pointer"
                    >
                      {image}
                    </button>
                  ) : (
                    image
                  )}
                  {multi && active && (
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-brand-700 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm dark:bg-brand-500">
                      <Check className="size-3" />
                      Dipilih
                    </span>
                  )}
                  <a
                    href={imgSrc}
                    target="_blank"
                    rel="noreferrer"
                    title="Lihat ukuran penuh"
                    aria-label={`Lihat desain ${i + 1} ukuran penuh`}
                    className="absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-lg bg-slate-900 text-white opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Maximize2 className="size-3.5" />
                  </a>
                </div>
                {multi && (
                  <span className="text-center text-xs font-medium text-slate-600 dark:text-slate-400">{label(i)}</span>
                )}
              </div>
            );
          })}
        </div>

        <a href={`${src}&download=1`} className={`mt-4 ${primaryButton}`}>
          <Download className="size-3.5" />
          Unduh {multi ? `desain ${chosen + 1}` : "brosur"} · PNG 1080×1350
        </a>
      </div>

      <div className="space-y-4">
        {approval && <ApprovalCard approval={approval} onDecide={onDecide} />}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <SectionLabel>Saran caption</SectionLabel>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {brochure.salesCaption && <AdItem index={0} label="Asli dari sales" text={brochure.salesCaption} />}
            {brochure.ads.map((ad, i) => (
              <AdItem key={i} index={i + (brochure.salesCaption ? 1 : 0)} label={CAPTION_STYLES[i]?.label} text={ad} />
            ))}
          </ul>

          {draft && onRevise && <RevisionBox key={brochure.id} onRevise={onRevise} />}
        </div>
      </div>
    </div>
  );
}

function VideoTab({
  video,
  brochureApproved,
  approval,
  onDecide,
}: {
  video?: PromoVideoState;
  brochureApproved: boolean;
  approval?: Approval;
  onDecide?: (id: string, approved: boolean, feedback?: string) => void;
}) {
  if (!video) {
    if (!brochureApproved) {
      return (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-200 p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <Clapperboard className="size-4" />
            </div>
            <div className="flex-1">
              <div className="font-semibold text-slate-900 dark:text-slate-100">Menunggu brosur disetujui</div>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                Editor Video akan mulai menyusun video setelah brosur disetujui bos, mengikuti brief dan pesan brosur tersebut.
              </p>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <Working
          icon={Clapperboard}
          tone="bg-brand-700 text-white dark:bg-brand-600 dark:text-white"
          title="Menyusun video…"
          text="Editor Video sedang menonton cuplikan klip lalu menyusun adegan mengikuti brosur yang disetujui."
        />
      </div>
    );
  }

  const seconds = planSeconds(video.plan);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[340px_1fr]">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <StatusLine label={`Video v${video.version}`} draft={video.status === "draft"} />
          <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            {seconds} dtk · {video.plan.scenes.length} adegan
          </span>
        </div>
        <div className="mx-auto max-w-[300px]">
          <VideoPreview key={video.id} plan={video.plan} />
        </div>
        <VideoDownload key={`unduh-${video.id}`} video={video} />
      </div>

      <div className="space-y-4">
        {approval && <ApprovalCard approval={approval} onDecide={onDecide} />}

        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {video.plan.scenes.some((s) => s.vo?.text) && (
            <div>
              <SectionLabel icon={<Mic className="size-3.5" />}>Naskah narator</SectionLabel>
              <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs leading-relaxed dark:divide-slate-800 dark:border-slate-800">
                {video.plan.scenes.map(
                  (scene, i) =>
                    scene.vo?.text && (
                      <li key={i} className="flex gap-3 px-3.5 py-2.5">
                        <span className="w-16 shrink-0 font-medium text-slate-400 capitalize dark:text-slate-500">
                          {scene.kind}
                        </span>
                        <span className="flex-1 text-slate-700 dark:text-slate-300">{scene.vo.text}</span>
                        {!scene.vo.src && (
                          <span className="shrink-0 text-[11px] text-amber-600 dark:text-amber-400">tanpa suara</span>
                        )}
                      </li>
                    ),
                )}
              </ol>
            </div>
          )}

          {video.clipNotes.length > 0 && (
            <div>
              <SectionLabel>Klip yang dikenali</SectionLabel>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {video.clipNotes.map((note) => (
                  <li
                    key={note}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type RenderStatus = {
  status: "rendering" | "done" | "error";
  progress: number;
  stage: "menyiapkan" | "bundle" | "browser" | "render" | "selesai";
  error?: string;
};

const STAGE_TEXT: Record<RenderStatus["stage"], string> = {
  menyiapkan: "Menyiapkan klip, suara & musik…",
  bundle: "Menyiapkan mesin video…",
  browser: "Menyiapkan perender (pertama kali bisa lama)…",
  render: "Merender video",
  selesai: "Selesai",
};

/** Render pratinjau menjadi file MP4 di server, lalu tombol unduh. */
function VideoDownload({ video }: { video: PromoVideoState }) {
  const [job, setJob] = useState<RenderStatus | null>(null);
  const [error, setError] = useState<string>();

  // Lanjutkan memantau bila render sudah berjalan (mis. halaman dimuat ulang).
  const rendering = job?.status === "rendering";
  useEffect(() => {
    let stop = false;
    const poll = async () => {
      const res = await fetch(`/api/office/video?id=${video.id}`).catch(() => undefined);
      const data = (await res?.json().catch(() => undefined)) as { job: RenderStatus | null } | undefined;
      if (stop) return;
      if (data) setJob(data.job);
      if (!data || data.job?.status === "rendering") setTimeout(poll, 1500);
    };
    void poll();
    return () => {
      stop = true;
    };
  }, [video.id, rendering]);

  async function start() {
    setError(undefined);
    const res = await fetch("/api/office/video", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: video.id }),
    });
    const data = (await res.json()) as { ok: boolean; job?: RenderStatus; error?: string };
    if (!data.ok || !data.job) setError(data.error ?? "Gagal memulai render.");
    else setJob(data.job);
  }

  if (job?.status === "done") {
    return (
      <a href={`/api/office/video/file?id=${video.id}`} className={`mt-3 ${primaryButton}`}>
        <Download className="size-3.5" />
        Unduh video v{video.version} · MP4 1080×1920
      </a>
    );
  }

  if (job?.status === "rendering") {
    const pct = Math.round(job.progress * 100);
    return (
      <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
            <Loader2 className="size-3.5 animate-spin text-brand-600 dark:text-brand-400" />
            {STAGE_TEXT[job.stage]}
          </span>
          {job.stage === "render" && <span className="tabular-nums">{pct}%</span>}
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            className="h-full rounded-full bg-brand-600 transition-all duration-500 dark:bg-brand-400"
            style={{ width: `${job.stage === "render" ? Math.max(3, pct) : 3}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3">
      <button type="button" onClick={() => void start()} className={primaryButton}>
        <Clapperboard className="size-3.5" />
        {job?.status === "error" ? "Coba render lagi" : "Buat file MP4"}
      </button>
      {(error || job?.error) && (
        <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-400">Render gagal: {(error || job?.error)?.slice(0, 160)}</p>
      )}
    </div>
  );
}

const LABEL_DOT: Record<LeadLabel, string> = {
  panas: "bg-rose-500",
  hangat: "bg-amber-500",
  dingin: "bg-sky-500",
  belum_cukup_info: "bg-slate-400",
};

function ReportTab({
  report,
  canReport,
  onMakeReport,
  onSelectLead,
}: {
  report?: SalesReport;
  canReport: boolean;
  onMakeReport?: () => Promise<void>;
  onSelectLead?: (leadId: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function make() {
    if (!onMakeReport) return;
    setBusy(true);
    try {
      await onMakeReport();
    } finally {
      setBusy(false);
    }
  }

  const button = onMakeReport && (
    <button type="button" onClick={() => void make()} disabled={busy || !canReport} className={primaryButton}>
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
      {busy ? "Agen Manajer menyusun laporan…" : report ? "Perbarui laporan" : "Buat laporan sekarang"}
    </button>
  );

  if (!report) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-sm text-center">
          <div className="mx-auto mb-3 grid size-11 place-items-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <BarChart3 className="size-5" />
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Laporan Harian Manajer</div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {canReport
              ? "Agen Manajer akan merangkum seluruh percakapan: siapa yang perlu dihubungi hari ini dan pertanyaan yang paling sering muncul."
              : "Laporan dapat dibuat setelah ada chat calon pembeli."}
          </p>
          <div className="mt-4">{button}</div>
        </div>
      </div>
    );
  }

  const stats: { label: LeadLabel; value: number }[] = [
    { label: "panas", value: report.counts.panas },
    { label: "hangat", value: report.counts.hangat },
    { label: "dingin", value: report.counts.dingin },
  ];
  const unclearCount = report.counts.belum_cukup_info ?? 0;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Laporan harian · Agen Manajer</div>
            <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">Diperbarui {report.at}</div>
          </div>
          {onMakeReport && (
            <button
              type="button"
              onClick={() => void make()}
              disabled={busy || !canReport}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-brand-500 dark:hover:bg-brand-600 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              {busy ? "Menyusun…" : "Perbarui laporan"}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 divide-y divide-slate-100 rounded-xl border border-slate-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800">
          <div className="px-4 py-3">
            <div className="text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">{report.total}</div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Total chat</div>
          </div>
          {stats.map(({ label, value }) => (
            <div key={label} className="px-4 py-3">
              <div className="text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">{value}</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className={`size-2 shrink-0 rounded-full ${LABEL_DOT[label]}`} />
                {LEAD_LABEL_TEXT[label]}
              </div>
            </div>
          ))}
        </div>

        {unclearCount > 0 && (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {unclearCount} chat masih berstatus {LEAD_LABEL_TEXT.belum_cukup_info}.
          </p>
        )}

        {report.summary && (
          <p className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {report.summary}
          </p>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <SectionLabel icon={<Phone className="size-3.5" />}>Hubungi hari ini</SectionLabel>
          {report.priorities.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Tidak ada pembeli yang perlu dihubungi hari ini.</p>
          ) : (
            <ol className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {report.priorities.map((p, i) => (
                <li key={p.leadId}>
                  <button
                    type="button"
                    onClick={() => onSelectLead?.(p.leadId)}
                    title="Buka chat pembeli ini"
                    className="flex w-full cursor-pointer items-start gap-3 px-3.5 py-3 text-left text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <span className="mt-px w-4 shrink-0 font-semibold text-slate-400 tabular-nums dark:text-slate-500">
                      {i + 1}.
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{p.name}</span>
                        {p.label && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className={`size-1.5 shrink-0 rounded-full ${LABEL_DOT[p.label]}`} />
                            {LEAD_LABEL_TEXT[p.label]}
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block leading-relaxed text-slate-600 dark:text-slate-300">{p.action}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <SectionLabel>Paling sering ditanyakan</SectionLabel>
          {report.objections.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Belum ada pola pertanyaan yang menonjol.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {report.objections.map((o) => (
                <li key={o} className="px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {o}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function ProLockedBox({
  title,
  description,
  onSwitchToPro,
}: {
  title: string;
  description: string;
  onSwitchToPro?: () => void;
}) {
  return (
    <div className="grid min-h-[300px] place-items-center rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
      <div className="max-w-sm">
        <div className="mx-auto mb-3 grid size-11 place-items-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <Lock className="size-5" />
        </div>
        <div className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{description}</p>
        {onSwitchToPro && (
          <button
            type="button"
            onClick={onSwitchToPro}
            className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-brand-700 px-4 text-xs font-semibold text-white transition hover:bg-brand-800 dark:bg-brand-500 dark:text-white dark:hover:bg-brand-600"
          >
            <Crown className="size-4" />
            Beralih ke Paket Pro
          </button>
        )}
      </div>
    </div>
  );
}

export function WorkOutput({
  listing,
  brief,
  brochure,
  video,
  report,
  approvals = [],
  onDecide,
  canReport = false,
  onMakeReport,
  onChooseDesign,
  onRevise,
  onSelectLead,
  onSubmitListing,
  activeTab,
  onTabChange,
  plan = "pro",
  onSwitchToPro,
}: {
  listing?: Listing;
  brief?: CreativeBrief;
  brochure?: Brochure;
  video?: PromoVideoState;
  report?: SalesReport;
  approvals?: Approval[];
  onDecide?: (id: string, approved: boolean, feedback?: string) => void;
  canReport?: boolean;
  onMakeReport?: () => Promise<void>;
  onChooseDesign?: (option: number) => void;
  onRevise?: (text: string) => Promise<boolean>;
  onSelectLead?: (leadId: string) => void;
  onSubmitListing?: (listing: ListingInput) => Promise<void>;
  activeTab?: WorkTab;
  onTabChange?: (tab: WorkTab) => void;
  plan?: DemoPlan;
  onSwitchToPro?: () => void;
}) {
  const [internalTab, setInternalTab] = useState<WorkTab>("brosur");
  const tab = activeTab ?? internalTab;
  const setTab = (next: WorkTab) => {
    if (onTabChange) onTabChange(next);
    else setInternalTab(next);
  };
  const isFree = plan === "free";

  if (!listing) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        {onSubmitListing ? (
          <ListingForm onSubmit={onSubmitListing} />
        ) : (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Belum ada listing.</p>
        )}
      </div>
    );
  }

  if (!brief) {
    return (
      <div className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <Photo src={listing.photos[0]} alt={listing.title} />
        <div className="p-4">
          <Working
            icon={Palette}
            tone="bg-brand-700 text-white dark:bg-brand-600 dark:text-white"
            title="Menyusun brief & brosur…"
            text="Desainer Grafis sedang membaca foto dan data properti untuk menentukan pesan utama dan menyusun brosur."
          />
        </div>
      </div>
    );
  }

  const tabs: { id: WorkTab; label: string; icon: LucideIcon; draft?: boolean; locked?: boolean }[] = [
    { id: "brosur", label: "Brosur & Iklan", icon: Palette, draft: brochure?.status === "draft" },
    { id: "video", label: "Video Promosi", icon: Clapperboard, draft: !isFree && video?.status === "draft", locked: isFree },
    { id: "laporan", label: "Laporan Manajer", icon: BarChart3, locked: isFree },
  ];

  const brochureApproval = approvals.find((a) => a.kind === "brosur");
  const videoApproval = !isFree ? approvals.find((a) => a.kind === "video") : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900" role="tablist">
          {tabs.map(({ id, label, icon: Icon, draft, locked }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                tab === id
                  ? "bg-brand-700 text-white dark:bg-brand-500"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              }`}
            >
              <Icon className="size-3.5" />
              <span>{label}</span>
              {locked ? (
                <Lock className={`size-3 ${tab === id ? "text-white" : "text-amber-600 dark:text-amber-400"}`} />
              ) : (
                draft && <span className="size-2 rounded-full bg-amber-400" title="Menunggu persetujuan" />
              )}
            </button>
          ))}
        </div>
      </div>

      {tab !== "laporan" && <BriefCard brief={brief} />}

      {tab === "brosur" ? (
        <BrochureTab
          brochure={brochure}
          approval={brochureApproval}
          onDecide={onDecide}
          onChooseDesign={onChooseDesign}
          onRevise={onRevise}
        />
      ) : tab === "video" ? (
        isFree ? (
          <ProLockedBox
            title="Editor Video Terkunci"
            description="Video promosi otomatis dari Editor Video tersedia di Paket Pro. Data video yang sudah ada tetap aman tersimpan."
            onSwitchToPro={onSwitchToPro}
          />
        ) : (
          <VideoTab
            video={video}
            brochureApproved={brochure?.status === "approved"}
            approval={videoApproval}
            onDecide={onDecide}
          />
        )
      ) : isFree ? (
        <ProLockedBox
          title="Laporan Manajer Terkunci"
          description="Ringkasan prioritas pembeli dan laporan harian Agen Manajer tersedia di Paket Pro."
          onSwitchToPro={onSwitchToPro}
        />
      ) : (
        <ReportTab report={report} canReport={canReport} onMakeReport={onMakeReport} onSelectLead={onSelectLead} />
      )}
    </div>
  );
}
