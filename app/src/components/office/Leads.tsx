"use client";

import Image from "next/image";
import {
  ArrowLeft,
  CheckCheck,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  Phone,
  Pin,
  RefreshCw,
  Repeat,
  Search,
  Send,
  UserCheck,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  LEAD_LABEL_TEXT,
  type Agent,
  type Lead,
  type LeadLabel,
  type Notification,
  type ReportTrigger,
  type SalesReport,
} from "@/lib/office/types";

export const MANAGER_CHAT_ID = "__manajer__";

const formatHour = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

const TRIGGER_TEXT: Record<ReportTrigger, (hourText: string) => string> = {
  jadwal: (h) => `Jadwal ${h}`,
  manual: () => "Diminta",
  simulasi: () => "Rekap awal",
};

const labelStyle: Record<LeadLabel, { text: string; dot: string; textClass: string }> = {
  panas: { text: LEAD_LABEL_TEXT.panas, dot: "bg-rose-500", textClass: "text-rose-700 dark:text-rose-400" },
  hangat: { text: LEAD_LABEL_TEXT.hangat, dot: "bg-amber-500", textClass: "text-amber-700 dark:text-amber-400" },
  dingin: { text: LEAD_LABEL_TEXT.dingin, dot: "bg-sky-500", textClass: "text-sky-700 dark:text-sky-400" },
  belum_cukup_info: { text: LEAD_LABEL_TEXT.belum_cukup_info, dot: "bg-slate-400", textClass: "text-slate-500 dark:text-slate-400" },
};

const FILTER_OPTIONS: { id: "all" | LeadLabel; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "panas", label: LEAD_LABEL_TEXT.panas },
  { id: "hangat", label: LEAD_LABEL_TEXT.hangat },
  { id: "dingin", label: LEAD_LABEL_TEXT.dingin },
];

/** Motif tipis khas wallpaper WhatsApp Web (SVG inline, tanpa file eksternal). */
const WA_PATTERN_LIGHT =
  "url(\"data:image/svg+xml,%3Csvg width='120' height='120' viewBox='0 0 120 120' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%23d8d1c5' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M16 26l10-8 10 8v12H16z'/%3E%3Cpath d='M23 38v-6h6v6'/%3E%3Crect x='74' y='18' width='22' height='15' rx='5'/%3E%3Cpath d='M78 33l-3 5 7-5'/%3E%3Ccircle cx='30' cy='86' r='9'/%3E%3Cpath d='M27 86l2 2 4-4'/%3E%3Cpath d='M82 76h18v14H82z'/%3E%3Cpath d='M82 81h18'/%3E%3Ccircle cx='60' cy='56' r='3'/%3E%3Cpath d='M54 14l4 4m0-4l-4 4'/%3E%3Cpath d='M104 54l5 5-5 5'/%3E%3C/g%3E%3C/svg%3E\")";

const WA_PATTERN_DARK =
  "url(\"data:image/svg+xml,%3Csvg width='120' height='120' viewBox='0 0 120 120' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%2316222a' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M16 26l10-8 10 8v12H16z'/%3E%3Cpath d='M23 38v-6h6v6'/%3E%3Crect x='74' y='18' width='22' height='15' rx='5'/%3E%3Cpath d='M78 33l-3 5 7-5'/%3E%3Ccircle cx='30' cy='86' r='9'/%3E%3Cpath d='M27 86l2 2 4-4'/%3E%3Cpath d='M82 76h18v14H82z'/%3E%3Cpath d='M82 81h18'/%3E%3Ccircle cx='60' cy='56' r='3'/%3E%3Cpath d='M54 14l4 4m0-4l-4 4'/%3E%3Cpath d='M104 54l5 5-5 5'/%3E%3C/g%3E%3C/svg%3E\")";

const AVATAR_TONES = [
  "bg-[#008069] text-white",
  "bg-[#154842] text-white",
  "bg-[#027eb5] text-white",
  "bg-[#6d4c41] text-white",
  "bg-[#5c6bc0] text-white",
];

function avatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export type SendChat = (msg: {
  as: "buyer" | "boss";
  leadId?: string;
  name?: string;
  text: string;
}) => Promise<string | undefined>;

function Composer({
  lead,
  bossName,
  onSend,
  onCreated,
}: {
  lead?: Lead;
  bossName: string;
  onSend: SendChat;
  onCreated: (leadId: string) => void;
}) {
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [as, setAs] = useState<"buyer" | "boss">(lead?.needsHuman ? "boss" : "buyer");
  const [sending, setSending] = useState(false);
  const isNew = !lead;
  const sender = isNew ? "buyer" : as;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      const id = await onSend({ as: sender, leadId: lead?.id, name, text });
      setText("");
      if (isNew && id) onCreated(id);
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-2 border-t border-[#e9edef] bg-[#f0f2f5] px-4 py-2.5 dark:border-[#222e35] dark:bg-[#202c33]"
    >
      {isNew ? (
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nama pembeli, mis. Pak Budi"
          aria-label="Nama pembeli"
          className="w-full rounded-xl bg-white px-3.5 py-2 text-[13px] text-[#111b21] placeholder:text-[#667781] focus:ring-2 focus:ring-[#00a884] focus:outline-none dark:bg-[#2a3942] dark:text-[#e9edef] dark:placeholder:text-[#8696a0]"
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="radiogroup"
            aria-label="Kirim sebagai"
            className="inline-flex rounded-full bg-white p-0.5 text-[11px] dark:bg-[#111b21]"
          >
            {(["buyer", "boss"] as const).map((v) => {
              const active = as === v;
              return (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setAs(v)}
                  className={`cursor-pointer rounded-full px-3 py-1 font-medium transition ${
                    active
                      ? "bg-[#008069] text-white dark:bg-[#00a884] dark:text-[#111b21]"
                      : "text-[#54656f] hover:text-[#111b21] dark:text-[#8696a0] dark:hover:text-[#e9edef]"
                  }`}
                >
                  {v === "buyer" ? `Sebagai ${lead.name}` : `Balas sebagai ${bossName}`}
                </button>
              );
            })}
          </div>
          <span className="hidden text-[11px] text-[#667781] sm:inline dark:text-[#8696a0]">
            {sender === "buyer" ? "Simulasi pesan masuk dari pembeli" : "Balasan langsung dari Anda"}
          </span>
        </div>
      )}

      <div className="flex items-center gap-2.5">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={sender === "buyer" ? "Ketik pesan sebagai pembeli…" : "Ketik pesan"}
          aria-label="Pesan"
          className="min-w-0 flex-1 rounded-full bg-white px-4 py-2.5 text-[14px] text-[#111b21] placeholder:text-[#667781] focus:ring-2 focus:ring-[#00a884] focus:outline-none dark:bg-[#2a3942] dark:text-[#e9edef] dark:placeholder:text-[#8696a0]"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          aria-label="Kirim pesan"
          title="Kirim pesan"
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-[#00a884] text-white transition hover:bg-[#008f72] disabled:cursor-not-allowed disabled:bg-[#d1d7db] disabled:text-[#8696a0] dark:bg-[#00a884] dark:text-[#111b21] dark:hover:bg-[#06cf9c] dark:disabled:bg-[#2a3942] dark:disabled:text-[#667781]"
        >
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </button>
      </div>
    </form>
  );
}

function ManagerAvatar({ size = "md" }: { size?: "md" | "sm" }) {
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-[#d1d7db] dark:bg-white dark:ring-[#3b4a54] ${
        size === "md" ? "size-11 p-1.5" : "size-10 p-1.5"
      }`}
    >
      <Image
        src="/brand/griyamatiq-icon.png"
        alt="Griyamatiq"
        width={40}
        height={40}
        className="size-full object-contain"
      />
    </span>
  );
}

function ManagerRow({
  latest,
  hourText,
  working,
  active,
  onClick,
}: {
  latest?: SalesReport;
  hourText: string;
  working: boolean;
  active: boolean;
  onClick: () => void;
}) {
  const preview = working
    ? "Menyusun laporan harian…"
    : latest
      ? latest.summary || `${latest.priorities.length} pembeli perlu dihubungi hari ini`
      : `Laporan harian otomatis pukul ${hourText}`;

  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active || undefined}
        className={`flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left transition ${
          active
            ? "bg-[#f0f2f5] dark:bg-[#2a3942]"
            : "bg-white hover:bg-[#f5f6f6] dark:bg-[#111b21] dark:hover:bg-[#202c33]"
        }`}
      >
        <ManagerAvatar size="md" />

        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[14px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                Agen Manajer
              </span>
              <span className="shrink-0 rounded bg-[#e7f7f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#008069] dark:bg-[#0a332c] dark:text-[#00a884]">
                Griyamatiq
              </span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[#667781] tabular-nums dark:text-[#8696a0]">
              <Pin className="size-3" aria-label="Disematkan" />
              <span>{latest ? latest.at : hourText}</span>
            </span>
          </span>

          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[12.5px] text-[#667781] dark:text-[#8696a0]">
              {working && <Loader2 className="size-3 shrink-0 animate-spin text-[#008069] dark:text-[#00a884]" />}
              <span className="truncate">{preview}</span>
            </span>

            {latest && latest.priorities.length > 0 && (
              <span className="shrink-0 rounded-full bg-[#008069] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums dark:bg-[#00a884] dark:text-[#111b21]">
                {latest.priorities.length} prioritas
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

function ManagerReportBubble({
  report,
  hourText,
  onOpenLead,
}: {
  report: SalesReport;
  hourText: string;
  onOpenLead: (leadId: string) => void;
}) {
  const triggerLabel = report.trigger ? TRIGGER_TEXT[report.trigger](hourText) : `Laporan ${hourText}`;
  const unclear = report.counts.belum_cukup_info ?? 0;

  return (
    <div className="relative max-w-[92%] self-start sm:max-w-[80%]">
      <BubbleTail side="left" className="text-white dark:text-[#202c33]" />
      <div className="rounded-lg rounded-tl-none bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-[#111b21] shadow-xs dark:bg-[#202c33] dark:text-[#e9edef]">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-[11.5px] font-semibold text-[#008069] dark:text-[#6ee7b7]">
            Agen Manajer · Griyamatiq
          </span>
          <span className="rounded-full bg-[#f0f2f5] px-2 py-0.5 text-[10.5px] font-medium text-[#54656f] dark:bg-[#2a3942] dark:text-[#aebac1]">
            {triggerLabel}
          </span>
        </div>

        {/* Ringkasan jumlah lead */}
        <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[#f5f6f6] px-2.5 py-1.5 text-[11.5px] text-[#54656f] dark:bg-[#111b21] dark:text-[#aebac1]">
          <span className="font-semibold text-[#111b21] tabular-nums dark:text-[#e9edef]">{report.total} chat</span>
          {(["panas", "hangat", "dingin"] as const).map((k) => (
            <span key={k} className="inline-flex items-center gap-1 tabular-nums">
              <span className={`size-1.5 rounded-full ${labelStyle[k].dot}`} />
              {report.counts[k]} {labelStyle[k].text.toLowerCase()}
            </span>
          ))}
          {unclear > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <span className={`size-1.5 rounded-full ${labelStyle.belum_cukup_info.dot}`} />
              {unclear} {labelStyle.belum_cukup_info.text.toLowerCase()}
            </span>
          )}
        </div>

        {report.summary && <p className="mb-3 text-[13px] leading-[19px]">{report.summary}</p>}

        {/* Daftar pembeli yang perlu dihubungi */}
        <div className="mb-2.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-[#111b21] dark:text-[#e9edef]">
            <Phone className="size-3 text-[#008069] dark:text-[#00a884]" />
            <span>Hubungi hari ini</span>
          </div>
          {report.priorities.length === 0 ? (
            <p className="text-xs text-[#667781] dark:text-[#8696a0]">Tidak ada pembeli yang perlu dihubungi hari ini.</p>
          ) : (
            <ol className="space-y-1.5">
              {report.priorities.map((p, i) => {
                const st = p.label ? labelStyle[p.label] : undefined;
                return (
                  <li key={p.leadId}>
                    <button
                      type="button"
                      onClick={() => onOpenLead(p.leadId)}
                      title={`Buka chat ${p.name}`}
                      className="group flex w-full cursor-pointer items-center gap-2 rounded-lg border border-[#e9edef] bg-[#f8f9fa] px-2.5 py-2 text-left transition hover:border-[#00a884] hover:bg-[#e7f7f2] dark:border-[#2a3942] dark:bg-[#111b21] dark:hover:border-[#00a884] dark:hover:bg-[#0a332c]"
                    >
                      <span className="w-4 shrink-0 self-start pt-0.5 text-[11.5px] font-semibold text-[#667781] tabular-nums dark:text-[#8696a0]">
                        {i + 1}.
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[12.5px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                            {p.name}
                          </span>
                          {st && (
                            <span className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${st.textClass}`}>
                              <span className={`size-1.5 rounded-full ${st.dot}`} />
                              {st.text}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[12px] leading-snug text-[#54656f] dark:text-[#aebac1]">
                          {p.action}
                        </span>
                      </span>
                      <ChevronRight className="size-3.5 shrink-0 text-[#8696a0] transition group-hover:translate-x-0.5 group-hover:text-[#008069] dark:group-hover:text-[#00a884]" />
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Pertanyaan yang paling sering muncul */}
        {report.objections.length > 0 && (
          <div className="mb-1.5 border-t border-[#e9edef] pt-2 dark:border-[#2a3942]">
            <div className="mb-1 text-[11.5px] font-semibold text-[#111b21] dark:text-[#e9edef]">
              Paling sering ditanyakan
            </div>
            <ul className="list-disc space-y-0.5 pl-4 text-[12px] text-[#54656f] marker:text-[#8696a0] dark:text-[#aebac1]">
              {report.objections.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-1 flex justify-end text-[10.5px] text-[#667781] tabular-nums dark:text-[#aebac1]">
          {report.at}
        </div>
      </div>
    </div>
  );
}

function LeadRow({ lead, active, onClick }: { lead: Lead; active: boolean; onClick: () => void }) {
  const label = lead.label ? labelStyle[lead.label] : undefined;
  const lastMsg = lead.messages[lead.messages.length - 1];
  const lastPreview = lastMsg ? lastMsg.text : lead.summary;
  const lastFromOffice = lastMsg && lastMsg.from !== "buyer";

  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        title={lead.reason}
        aria-current={active || undefined}
        className={`flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left transition ${
          active
            ? "bg-[#f0f2f5] dark:bg-[#2a3942]"
            : "bg-white hover:bg-[#f5f6f6] dark:bg-[#111b21] dark:hover:bg-[#202c33]"
        }`}
      >
        <span
          className={`grid size-11 shrink-0 place-items-center rounded-full text-[13px] font-semibold ${avatarTone(lead.name)}`}
        >
          {initials(lead.name)}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[14px] font-medium text-[#111b21] dark:text-[#e9edef]">{lead.name}</span>
              {lead.wa && <MessageCircle aria-label="WhatsApp" className="size-3 shrink-0 text-[#00a884]" />}
              {lead.tg && <Send aria-label="Telegram" className="size-3 shrink-0 text-sky-500" />}
              {lead.live && <span className="text-[10px] font-semibold text-[#008069] dark:text-[#00a884]">live</span>}
              {(lead.followUps ?? 0) > 0 && (
                <span
                  title={`Follow-up ${lead.followUps}x`}
                  className="inline-flex items-center gap-0.5 text-[10px] text-[#667781] dark:text-[#8696a0]"
                >
                  <Repeat className="size-2.5" />
                  {lead.followUps}
                </span>
              )}
            </span>
            {lastMsg && (
              <span
                className={`shrink-0 text-[11px] tabular-nums ${
                  lead.needsHuman ? "font-semibold text-[#00a884]" : "text-[#667781] dark:text-[#8696a0]"
                }`}
              >
                {lastMsg.at}
              </span>
            )}
          </span>

          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className="flex min-w-0 flex-1 items-center gap-1 text-[12.5px] text-[#667781] dark:text-[#8696a0]">
              {lastFromOffice && <CheckCheck className="size-3.5 shrink-0 text-[#53bdeb]" />}
              <span className="truncate">
                {lead.optedOut ? "Berhenti · " : ""}
                {lastPreview}
              </span>
            </span>

            <span className="flex shrink-0 items-center gap-1.5">
              {label ? (
                <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${label.textClass}`}>
                  <span className={`size-1.5 rounded-full ${label.dot}`} />
                  {label.text}
                </span>
              ) : (
                <Loader2 className="size-3 animate-spin text-[#8696a0]" />
              )}
              {lead.needsHuman && (
                <span
                  title="Perlu balasan Anda"
                  className="grid size-4 place-items-center rounded-full bg-[#00a884] text-[10px] font-bold text-white dark:text-[#111b21]"
                >
                  !
                </span>
              )}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

/** Ekor kecil di sudut atas balon chat persis WhatsApp. */
function BubbleTail({ side, className }: { side: "left" | "right"; className: string }) {
  return side === "left" ? (
    <svg viewBox="0 0 8 13" width="8" height="13" aria-hidden className={`absolute top-0 -left-[7px] ${className}`}>
      <path d="M1.533 3.568L8 12.193V1H2.812C1.042 1 .474 2.156 1.533 3.568z" fill="currentColor" />
    </svg>
  ) : (
    <svg viewBox="0 0 8 13" width="8" height="13" aria-hidden className={`absolute top-0 -right-[7px] ${className}`}>
      <path d="M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z" fill="currentColor" />
    </svg>
  );
}

export function Leads({
  leads,
  notifications,
  bossName,
  selectedId,
  onSelect,
  onSend,
  dayOffset = 0,
  canChat,
  composingNew = false,
  onComposingChange,
  locked = false,
  onSwitchToPro,
  reports = [],
  reportHour = 8,
  managerAgent,
  onMakeReport,
}: {
  leads: Lead[];
  notifications: Notification[];
  bossName: string;
  selectedId?: string;
  onSelect: (id?: string) => void;
  onSend?: SendChat;
  dayOffset?: number;
  canChat: boolean;
  composingNew?: boolean;
  onComposingChange?: (composing: boolean) => void;
  locked?: boolean;
  onSwitchToPro?: () => void;
  reports?: SalesReport[];
  reportHour?: number;
  managerAgent?: Agent;
  onMakeReport?: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<"all" | LeadLabel>("all");
  const [query, setQuery] = useState("");
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [requestingReport, setRequestingReport] = useState(false);

  const hourText = formatHour(reportHour);
  const latestReport = reports[reports.length - 1];
  const managerWorking = requestingReport || managerAgent?.status === "working";
  const buyerLeadCount = leads.filter((l) => l.messages.some((m) => m.from === "buyer")).length;
  const canRequestReport = Boolean(onMakeReport) && buyerLeadCount > 0 && !managerWorking;

  async function requestReport() {
    if (!onMakeReport || !canRequestReport) return;
    setRequestingReport(true);
    try {
      await onMakeReport();
    } finally {
      setRequestingReport(false);
    }
  }

  const q = query.trim().toLowerCase();
  const showManagerRow =
    filter === "all" && (!q || "agen manajer griyamatiq laporan kepala kantor".includes(q));
  const filteredLeads = leads.filter((l) => {
    if (filter !== "all" && l.label !== filter) return false;
    if (!q) return true;
    return (
      l.name.toLowerCase().includes(q) ||
      l.summary.toLowerCase().includes(q) ||
      l.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  });

  const isManagerSelected =
    !composingNew && (selectedId === MANAGER_CHAT_ID || (!selectedId && leads.length === 0));
  const selected =
    composingNew || isManagerSelected
      ? undefined
      : (leads.find((l) => l.id === selectedId) ?? filteredLeads[0] ?? leads[0]);
  const chatRef = useRef<HTMLDivElement>(null);
  const messageCount = isManagerSelected ? reports.length : (selected?.messages.length ?? 0);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [selected?.id, isManagerSelected, messageCount, managerWorking]);

  if (locked) {
    return (
      <div className="grid h-full min-h-[380px] place-items-center rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-3 grid size-11 place-items-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <Lock className="size-5" />
          </div>
          <div className="text-base font-semibold text-slate-900 dark:text-slate-100">Chat pembeli ada di Paket Pro</div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Agen CS membalas chat, follow-up otomatis, dan Agen Kualifikasi menilai keseriusan calon pembeli.
            {leads.length > 0 ? ` ${leads.length} chat yang sudah masuk tetap tersimpan.` : ""}
          </p>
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

  const canAct = canChat && Boolean(onSend);
  const showRightOnMobile = composingNew || mobileChatOpen;
  const selectedLabel = selected?.label ? labelStyle[selected.label] : undefined;

  return (
    <div className="grid h-full min-h-[520px] grid-cols-1 overflow-hidden rounded-2xl border border-[#e9edef] bg-white md:grid-cols-[340px_1fr] lg:grid-cols-[370px_1fr] dark:border-[#222e35] dark:bg-[#111b21]">
      {/* Kolom kiri: daftar chat ala WhatsApp Web */}
      <aside
        className={`flex min-h-0 min-w-0 flex-col border-[#e9edef] bg-white md:border-r dark:border-[#222e35] dark:bg-[#111b21] ${
          showRightOnMobile ? "hidden md:flex" : "flex"
        }`}
      >
        {/* Pencarian & filter pill bulat khas WhatsApp */}
        <div className="space-y-2.5 border-b border-[#e9edef] px-3 py-2.5 dark:border-[#222e35]">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 size-4 text-[#54656f] dark:text-[#8696a0]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari percakapan atau nama pembeli"
              aria-label="Cari percakapan"
              className="h-9 w-full rounded-full bg-[#f0f2f5] pr-8 pl-10 text-[13px] text-[#111b21] placeholder:text-[#54656f] focus:ring-2 focus:ring-[#00a884] focus:outline-none dark:bg-[#202c33] dark:text-[#e9edef] dark:placeholder:text-[#8696a0]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 grid size-5 cursor-pointer place-items-center rounded-full text-[#54656f] hover:text-[#111b21] dark:text-[#8696a0] dark:hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const count = opt.id === "all" ? leads.length : leads.filter((l) => l.label === opt.id).length;
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-medium transition ${
                    active
                      ? "bg-[#d9fdd3] text-[#008069] dark:bg-[#0a332c] dark:text-[#00a884]"
                      : "bg-[#f0f2f5] text-[#54656f] hover:bg-[#e9edef] dark:bg-[#202c33] dark:text-[#8696a0] dark:hover:bg-[#2a3942]"
                  }`}
                >
                  {opt.label}
                  <span className="tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {notifications.length > 0 && (
            <ul className="space-y-1.5 border-b border-[#e9edef] p-2.5 dark:border-[#222e35]">
              {notifications.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onComposingChange?.(false);
                      onSelect(n.leadId);
                      setMobileChatOpen(true);
                    }}
                    className="flex w-full cursor-pointer items-start gap-2 rounded-xl border border-l-4 border-[#e9edef] border-l-rose-600 bg-white px-2.5 py-2 text-left text-xs leading-relaxed text-[#111b21] transition hover:bg-[#f5f6f6] dark:border-[#222e35] dark:border-l-rose-500 dark:bg-[#202c33] dark:text-[#e9edef] dark:hover:bg-[#2a3942]"
                  >
                    <Flame className="mt-0.5 size-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span className="line-clamp-3">
                      <span className="font-semibold text-rose-700 dark:text-rose-400">Lead prioritas</span> · {n.text}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {showManagerRow || filteredLeads.length > 0 ? (
            <ul className="divide-y divide-[#f0f2f5] dark:divide-[#202c33]">
              {showManagerRow && (
                <ManagerRow
                  latest={latestReport}
                  hourText={hourText}
                  working={managerWorking}
                  active={isManagerSelected}
                  onClick={() => {
                    onComposingChange?.(false);
                    onSelect(MANAGER_CHAT_ID);
                    setMobileChatOpen(true);
                  }}
                />
              )}
              {filteredLeads.map((lead) => (
                <LeadRow
                  key={lead.id}
                  lead={lead}
                  active={!composingNew && !isManagerSelected && lead.id === selected?.id}
                  onClick={() => {
                    onComposingChange?.(false);
                    onSelect(lead.id);
                    setMobileChatOpen(true);
                  }}
                />
              ))}
            </ul>
          ) : null}

          {filteredLeads.length === 0 && (
            <div className="px-5 py-10 text-center">
              <MessageSquare className="mx-auto mb-2 size-6 text-[#aebac1] dark:text-[#3b4a54]" />
              <p className="text-xs text-[#667781] dark:text-[#8696a0]">
                {leads.length === 0
                  ? canChat
                    ? "Belum ada chat pembeli masuk."
                    : "Chat pembeli muncul setelah brosur & video disetujui."
                  : "Tidak ada percakapan yang cocok."}
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Kolom kanan: ruang percakapan ala WhatsApp Web */}
      <section className={`flex min-h-0 min-w-0 flex-col ${showRightOnMobile ? "flex" : "hidden md:flex"}`}>
        {isManagerSelected ? (
          <>
            {/* Header chat Agen Manajer */}
            <div className="flex min-h-[60px] items-center gap-3 border-b border-[#e9edef] bg-[#f0f2f5] px-4 py-2 dark:border-[#222e35] dark:bg-[#202c33]">
              <button
                type="button"
                onClick={() => setMobileChatOpen(false)}
                aria-label="Kembali ke daftar chat"
                className="-ml-1 grid size-8 cursor-pointer place-items-center rounded-full text-[#54656f] transition hover:bg-[#e9edef] md:hidden dark:text-[#aebac1] dark:hover:bg-[#2a3942]"
              >
                <ArrowLeft className="size-4" />
              </button>
              <ManagerAvatar size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-medium text-[#111b21] dark:text-[#e9edef]">Agen Manajer</span>
                  <span className="rounded bg-[#e7f7f2] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#008069] dark:bg-[#0a332c] dark:text-[#00a884]">
                    Griyamatiq
                  </span>
                </div>
                <p
                  className={`truncate text-xs ${
                    managerWorking
                      ? "font-medium text-[#008069] dark:text-[#00a884]"
                      : "text-[#667781] dark:text-[#8696a0]"
                  }`}
                >
                  {managerWorking
                    ? "Sedang menyusun laporan harian…"
                    : `Kepala Kantor · Laporan harian otomatis pukul ${hourText}`}
                </p>
              </div>
            </div>

            {/* Area pesan laporan Agen Manajer dengan wallpaper WhatsApp */}
            <div className="relative min-h-0 flex-1 overflow-hidden bg-[#efeae2] dark:bg-[#0b141a]">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 dark:hidden"
                style={{ backgroundImage: WA_PATTERN_LIGHT, backgroundRepeat: "repeat" }}
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 hidden dark:block"
                style={{ backgroundImage: WA_PATTERN_DARK, backgroundRepeat: "repeat" }}
              />

              <div ref={chatRef} className="relative z-10 flex h-full flex-col gap-3 overflow-y-auto px-4 py-4 sm:px-8">
                <div className="self-center rounded-lg bg-white px-3 py-1 text-[11px] font-medium text-[#54656f] shadow-xs dark:bg-[#182229] dark:text-[#8696a0]">
                  Jadwal laporan harian · Setiap hari pukul {hourText}
                  {dayOffset > 0 ? ` (Simulasi H+${dayOffset})` : ""}
                </div>

                {reports.length === 0 ? (
                  <div className="relative max-w-[90%] self-start sm:max-w-[76%]">
                    <BubbleTail side="left" className="text-white dark:text-[#202c33]" />
                    <div className="rounded-lg rounded-tl-none bg-white px-3.5 py-2.5 text-[13.5px] leading-[20px] text-[#111b21] shadow-xs dark:bg-[#202c33] dark:text-[#e9edef]">
                      <div className="mb-1 text-[11.5px] font-semibold text-[#008069] dark:text-[#6ee7b7]">
                        Agen Manajer · Griyamatiq
                      </div>
                      <p>
                        Halo {bossName}, saya Agen Manajer Griyamatiq. Setiap hari pukul {hourText} saya mengirim laporan
                        harian berisi daftar calon pembeli prioritas yang perlu Anda hubungi beserta pertanyaan yang paling
                        sering muncul.
                      </p>
                      <p className="mt-2 text-[12.5px] text-[#667781] dark:text-[#8696a0]">
                        {buyerLeadCount > 0
                          ? `Saat ini ada ${buyerLeadCount} percakapan pembeli. Klik tombol "Minta laporan sekarang" di bawah bila ingin melihat rangkuman sekarang.`
                          : "Laporan otomatis akan berjalan setelah ada chat calon pembeli yang masuk."}
                      </p>
                    </div>
                  </div>
                ) : (
                  reports.map((rep) => (
                    <ManagerReportBubble
                      key={rep.id}
                      report={rep}
                      hourText={hourText}
                      onOpenLead={(leadId) => {
                        onComposingChange?.(false);
                        onSelect(leadId);
                        setMobileChatOpen(true);
                      }}
                    />
                  ))
                )}

                {managerWorking && (
                  <div className="relative max-w-[80%] self-start">
                    <BubbleTail side="left" className="text-white dark:text-[#202c33]" />
                    <div className="inline-flex items-center gap-2 rounded-lg rounded-tl-none bg-white px-3.5 py-2 text-xs text-[#54656f] shadow-xs dark:bg-[#202c33] dark:text-[#aebac1]">
                      <Loader2 className="size-3.5 animate-spin text-[#008069] dark:text-[#00a884]" />
                      <span>Agen Manajer sedang menyusun laporan…</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer aksi Agen Manajer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e9edef] bg-[#f0f2f5] px-4 py-2.5 dark:border-[#222e35] dark:bg-[#202c33]">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#54656f] dark:text-[#8696a0]">
                <Clock className="size-3.5 shrink-0 text-[#008069] dark:text-[#00a884]" />
                <span>Otomatis setiap hari pukul {hourText}</span>
              </span>
              {onMakeReport && (
                <button
                  type="button"
                  onClick={() => void requestReport()}
                  disabled={!canRequestReport}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#008069] px-4 text-xs font-semibold text-white transition hover:bg-[#006c58] disabled:cursor-not-allowed disabled:bg-[#d1d7db] disabled:text-[#8696a0] dark:bg-[#00a884] dark:text-[#111b21] dark:hover:bg-[#06cf9c] dark:disabled:bg-[#2a3942] dark:disabled:text-[#667781]"
                >
                  {managerWorking ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                  <span>
                    {managerWorking
                      ? "Menyusun laporan…"
                      : latestReport
                        ? "Perbarui laporan sekarang"
                        : "Minta laporan sekarang"}
                  </span>
                </button>
              )}
            </div>
          </>
        ) : selected || composingNew ? (
          <>
            {/* Header chat WhatsApp */}
            <div className="flex min-h-[60px] items-center gap-3 border-b border-[#e9edef] bg-[#f0f2f5] px-4 py-2 dark:border-[#222e35] dark:bg-[#202c33]">
              <button
                type="button"
                onClick={() => {
                  if (composingNew) onComposingChange?.(false);
                  setMobileChatOpen(false);
                }}
                aria-label="Kembali ke daftar chat"
                className={`-ml-1 grid size-8 cursor-pointer place-items-center rounded-full text-[#54656f] transition hover:bg-[#e9edef] dark:text-[#aebac1] dark:hover:bg-[#2a3942] ${
                  composingNew ? "grid" : "grid md:hidden"
                }`}
              >
                <ArrowLeft className="size-4" />
              </button>

              {composingNew ? (
                <div>
                  <div className="text-[15px] font-medium text-[#111b21] dark:text-[#e9edef]">Chat baru sebagai pembeli</div>
                  <div className="text-xs text-[#667781] dark:text-[#8696a0]">
                    Agen CS akan langsung membalas percakapan ini.
                  </div>
                </div>
              ) : (
                selected && (
                  <>
                    <span
                      className={`grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold ${avatarTone(selected.name)}`}
                    >
                      {initials(selected.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-medium text-[#111b21] dark:text-[#e9edef]">
                          {selected.name}
                        </span>
                        {selectedLabel && (
                          <span className={`inline-flex items-center gap-1 text-xs font-medium ${selectedLabel.textClass}`}>
                            <span className={`size-1.5 rounded-full ${selectedLabel.dot}`} />
                            {selectedLabel.text}
                          </span>
                        )}
                      </div>
                      <p
                        className="truncate text-xs text-[#667781] dark:text-[#8696a0]"
                        title={selected.reason || selected.summary}
                      >
                        {selected.reason || selected.summary}
                      </p>
                    </div>
                    {selected.needsHuman && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white">
                        <UserCheck className="size-3" />
                        Perlu balasan Anda
                      </span>
                    )}
                  </>
                )
              )}
            </div>

            {/* Area pesan dengan wallpaper khas WhatsApp Web */}
            {selected ? (
              <div className="relative min-h-0 flex-1 overflow-hidden bg-[#efeae2] dark:bg-[#0b141a]">
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 dark:hidden"
                  style={{ backgroundImage: WA_PATTERN_LIGHT, backgroundRepeat: "repeat" }}
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 hidden dark:block"
                  style={{ backgroundImage: WA_PATTERN_DARK, backgroundRepeat: "repeat" }}
                />

                <div ref={chatRef} className="relative z-10 flex h-full flex-col gap-1.5 overflow-y-auto px-4 py-4 sm:px-8">
                  <div className="mb-2 self-center rounded-lg bg-white px-3 py-1 text-[11px] font-medium text-[#54656f] shadow-xs dark:bg-[#182229] dark:text-[#8696a0]">
                    {dayOffset > 0 ? `Simulasi H+${dayOffset}` : "Hari ini"}
                  </div>

                  {selected.messages.map((m, i) => {
                    const isBuyer = m.from === "buyer";
                    const isHuman = m.from === "human";
                    const prevFrom = selected.messages[i - 1]?.from;
                    const isFirstInGroup = prevFrom !== m.from;
                    const sender = isBuyer ? undefined : isHuman ? `${bossName} (Bos)` : m.followUp ? "Agen CS · Follow-up" : "Agen CS";

                    return (
                      <div
                        key={i}
                        className={`relative max-w-[82%] sm:max-w-[70%] ${
                          isBuyer ? "self-start" : "self-end"
                        } ${isFirstInGroup && i > 0 ? "mt-2" : ""}`}
                      >
                        {isFirstInGroup && (
                          <BubbleTail
                            side={isBuyer ? "left" : "right"}
                            className={
                              isBuyer
                                ? "text-white dark:text-[#202c33]"
                                : "text-[#d9fdd3] dark:text-[#005c4b]"
                            }
                          />
                        )}
                        <div
                          className={`flow-root rounded-lg px-3 py-1.5 text-[13.5px] leading-[19px] shadow-xs ${
                            isBuyer
                              ? `${isFirstInGroup ? "rounded-tl-none" : ""} bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef]`
                              : `${isFirstInGroup ? "rounded-tr-none" : ""} bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]`
                          }`}
                        >
                          {sender && isFirstInGroup && (
                            <div
                              className={`mb-0.5 text-[11.5px] font-semibold ${
                                isHuman
                                  ? "text-[#c2571a] dark:text-amber-300"
                                  : "text-[#008069] dark:text-[#6ee7b7]"
                              }`}
                            >
                              {sender}
                            </div>
                          )}
                          <span className="whitespace-pre-wrap">{m.text}</span>
                          <span className="float-right mt-1.5 -mb-0.5 ml-3 inline-flex items-center gap-1 text-[10.5px] text-[#667781] tabular-nums dark:text-[#aebac1]">
                            <span>{m.at}</span>
                            {!isBuyer && <CheckCheck className="size-3.5 text-[#53bdeb]" />}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="relative grid min-h-0 flex-1 place-items-center bg-[#efeae2] p-6 text-center dark:bg-[#0b141a]">
                <div className="max-w-xs rounded-xl bg-white px-5 py-4 shadow-xs dark:bg-[#202c33]">
                  <MessageSquare className="mx-auto mb-2 size-6 text-[#00a884]" />
                  <p className="text-xs leading-relaxed text-[#54656f] dark:text-[#8696a0]">
                    Masukkan nama pembeli dan pesan pertama di bawah untuk mencoba balasan langsung dari Agen CS.
                  </p>
                </div>
              </div>
            )}

            {canAct && onSend && (
              <Composer
                key={selected?.id ?? "new"}
                lead={selected}
                bossName={bossName}
                onSend={onSend}
                onCreated={(id) => {
                  onComposingChange?.(false);
                  onSelect(id);
                  setMobileChatOpen(true);
                }}
              />
            )}
          </>
        ) : (
          <div className="grid flex-1 place-items-center bg-[#f0f2f5] p-8 text-center dark:bg-[#222e35]">
            <div className="max-w-xs">
              <MessageCircle className="mx-auto mb-3 size-10 text-[#aebac1] dark:text-[#667781]" />
              <div className="text-base font-medium text-[#41525d] dark:text-[#e9edef]">Percakapan Calon Pembeli</div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#667781] dark:text-[#8696a0]">
                {canChat
                  ? "Pilih salah satu percakapan di kiri atau klik Chat baru untuk memulai."
                  : "Setelah brosur & video disetujui, percakapan calon pembeli akan muncul di sini."}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
