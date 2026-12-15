import "server-only";
import { adsEnabled } from "@/lib/meta/ads";
import { whatsappEnabled } from "@/lib/meta/whatsapp";
import { telegramBotUsername, telegramEnabled } from "@/lib/telegram/bot";
import { createInitialState, DEFAULT_REPORT_HOUR } from "./sample";
import type { Agent, AgentId, LogEntry, OfficeState } from "./types";

type Listener = (state: OfficeState) => void;

const DAY_MS = 86_400_000;

/** Jam laporan harian dari REPORT_HOUR di .env.local (0–23), default 08:00. */
function configuredReportHour(): number {
  const raw = process.env.REPORT_HOUR?.trim();
  if (!raw) return DEFAULT_REPORT_HOUR;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 23 ? n : DEFAULT_REPORT_HOUR;
}

type Store = {
  state: OfficeState;
  listeners: Set<Listener>;
  /** Naik setiap reset, agar pekerjaan agen dari sesi lama berhenti menulis ke papan. */
  run: number;
  /** Jumlah pekerjaan yang sedang berjalan per agen (Agen CS bisa melayani beberapa chat sekaligus). */
  busy: Record<AgentId, number>;
  /** Foto hasil unggah, disajikan lewat /api/office/photo/[id] agar state tetap ringan. */
  photos: Map<string, { mimeType: string; data: Buffer }>;
  /** Rekaman VO (WAV), disajikan lewat /api/office/audio/[id]. */
  audio: Map<string, Buffer>;
  emitScheduled: boolean;
  /** Selisih jam kantor dari jam asli (ms), untuk simulasi "lompat hari" */
  offsetMs?: number;
  /** Slot jadwal laporan harian terakhir yang sudah dilewati/dijalankan (ms) */
  lastReportSlotMs?: number;
};

// Disimpan di globalThis agar tidak hilang saat hot reload `next dev`.
const g = globalThis as unknown as { officeStore?: Store };

const idleBusy = (): Record<AgentId, number> => ({ desainer: 0, video: 0, cs: 0, kualifikasi: 0, manajer: 0 });

const freshState = () =>
  createInitialState(
    {
      whatsapp: whatsappEnabled(),
      metaAds: adsEnabled(),
      telegram: telegramEnabled(),
      telegramBot: telegramBotUsername(),
    },
    configuredReportHour(),
  );

function store(): Store {
  g.officeStore ??= {
    state: freshState(),
    listeners: new Set(),
    run: 0,
    busy: idleBusy(),
    photos: new Map(),
    audio: new Map(),
    emitScheduled: false,
  };
  // State dari sebelum hot reload belum punya field baru.
  g.officeStore.state.integrations ??= freshState().integrations;
  g.officeStore.state.integrations.telegram ??= telegramEnabled();
  g.officeStore.state.dayOffset ??= 0;
  g.officeStore.state.reportHour ??= configuredReportHour();
  g.officeStore.state.reports ??= g.officeStore.state.report ? [g.officeStore.state.report] : [];
  if (g.officeStore.state.listing?.contactName) {
    g.officeStore.state.bossName = g.officeStore.state.listing.contactName;
  }
  // Bersihkan sisa agen `kreatif` dari sebelum hot reload tanpa mereset data kantor.
  if (g.officeStore.state.agents.some((a) => (a.id as string) === "kreatif")) {
    g.officeStore.state.agents = g.officeStore.state.agents.filter((a) => (a.id as string) !== "kreatif");
    for (const entry of g.officeStore.state.log) {
      if ((entry.actor as string) === "kreatif") entry.actor = "desainer";
    }
  }
  return g.officeStore;
}

export const getState = () => store().state;
export const currentRun = () => store().run;
export const isCurrent = (run: number) => store().run === run;
export const photos = () => store().photos;
export const audio = () => (store().audio ??= new Map());
export const lastReportSlot = () => store().lastReportSlotMs;
export function setLastReportSlot(ms?: number) {
  store().lastReportSlotMs = ms;
}

/** Kirim state ke semua browser. Digabung per 80 ms agar tidak membanjiri saat banyak perubahan kecil. */
function emit() {
  const s = store();
  if (s.emitScheduled) return;
  s.emitScheduled = true;
  setTimeout(() => {
    s.emitScheduled = false;
    for (const listener of s.listeners) listener(s.state);
  }, 80);
}

export function subscribe(listener: Listener): () => void {
  store().listeners.add(listener);
  return () => store().listeners.delete(listener);
}

/** Ubah papan kerja. Diabaikan bila `run` berasal dari sesi sebelum reset. */
export function mutate(fn: (state: OfficeState) => void, run = store().run) {
  if (!isCurrent(run)) return;
  fn(store().state);
  emit();
}

export function resetStore() {
  const s = store();
  s.run += 1;
  s.state = freshState();
  s.busy = idleBusy();
  s.offsetMs = 0;
  s.lastReportSlotMs = undefined;
  s.photos.clear();
  audio().clear();
  emit();
  return s.run;
}

/** Jam kantor (ms). Sama dengan jam asli kecuali waktu sudah dilompati. */
export const now = () => Date.now() + (store().offsetMs ?? 0);

export function advanceClock(days: number) {
  const s = store();
  s.offsetMs = (s.offsetMs ?? 0) + days * DAY_MS;
  mutate((state) => {
    state.dayOffset += days;
  });
}

export function clock(): string {
  const time = new Date(now()).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const days = getState().dayOffset;
  return days > 0 ? `H+${days} ${time}` : time;
}

export function addLog(run: number, actor: LogEntry["actor"], text: string) {
  mutate((state) => {
    state.log.push({ at: clock(), actor, text });
  }, run);
}

export function setAgent(run: number, id: AgentId, patch: Partial<Agent>) {
  mutate((state) => {
    const agent = state.agents.find((a) => a.id === id);
    if (agent) Object.assign(agent, patch);
  }, run);
}

export function busyCount(id: AgentId) {
  return store().busy[id];
}

export function changeBusy(id: AgentId, delta: number) {
  store().busy[id] = Math.max(0, store().busy[id] + delta);
  return store().busy[id];
}
