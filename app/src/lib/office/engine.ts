import "server-only";
import { randomUUID } from "node:crypto";
import { formatRupiah, formatRupiahShort } from "@/lib/format";
import { adsDailyBudget, adsEnabled, createAds, createCampaign, setStatus } from "@/lib/meta/ads";
import {
  followUpTemplate,
  sendWhatsAppTemplate,
  sendWhatsAppText,
  type IncomingWhatsApp,
} from "@/lib/meta/whatsapp";
import {
  fullName,
  isSalesAccount,
  refreshTelegramHandler,
  sendTelegramText,
  sendTyping,
  startTelegramPolling,
  telegramEnabled,
  type TelegramMessage,
} from "@/lib/telegram/bot";
import {
  runCreative,
  runCs,
  runFollowUp,
  runQualify,
  runReport,
  runVideoEditor,
} from "./agents";
import { pickDesigns, renderBrochure } from "./brochure-image";
import { sampleClips, samplePhotos } from "./sample";
import { buyerScripts, type BuyerScript } from "./simulator";
import {
  addLog,
  advanceClock,
  busyCount,
  changeBusy,
  clock,
  currentRun,
  getState,
  isCurrent,
  lastReportSlot,
  mutate,
  now,
  photos,
  audio,
  resetStore,
  setAgent,
  setLastReportSlot,
} from "./store";
import type {
  AgentId,
  Approval,
  Brochure,
  BrochureDesign,
  ChatMessage,
  LeadLabel,
  ListingImage,
  ListingInput,
  Listing,
  OfficeState,
  ReportTrigger,
  SalesReport,
} from "./types";
import { buildVideoPlan, fitPlanToVoice, VIDEO_CONCEPTS } from "./video-plan";
import { BROCHURE_LAYOUTS, BROCHURE_PALETTES, LEAD_LABEL_TEXT } from "./types";
import { prepareMap } from "./map-image";
import { getUpload, toVideoClip } from "./uploads";
import { planSeconds, type VideoPlan } from "@/remotion/types";
import { speakLines, ttsEnabled } from "@/lib/ai/tts";

const MAP_TIMEOUT_MS = 30_000;

/** Nada narator per jenis adegan, mengikuti struktur VO iklan: hook → penawaran → manfaat → ajakan. */
const VO_TONE: Record<VideoPlan["scenes"][number]["kind"], string> = {
  pembuka: "animated and excited, rising intonation on the question, big enthusiastic lift on the promise",
  harga: "very excited and upbeat, punchy, strongly stressing each number like announcing a great deal",
  tur: "bright, lively and enthusiastic",
  lokasi: "upbeat, quick and lively",
  ajakan: "maximum energy, urgent and exciting, strong emphatic call to action",
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tandai agen sedang bekerja (dengan progress bar berjalan) selama `fn` dijalankan. */
async function work<T>(run: number, id: AgentId, task: string, fn: () => Promise<T>): Promise<T> {
  changeBusy(id, 1);
  setAgent(run, id, { status: "working", task, progress: 8 });
  const ticker = setInterval(() => {
    mutate((state) => {
      const agent = state.agents.find((a) => a.id === id);
      if (agent?.status === "working") agent.progress = Math.round((agent.progress ?? 0) + (95 - (agent.progress ?? 0)) * 0.12);
    }, run);
  }, 700);
  try {
    return await fn();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    addLog(run, id, `Gagal: ${message.slice(0, 140)}`);
    setAgent(run, id, { status: "idle", task: "Gagal, lihat log aktivitas" });
    throw err;
  } finally {
    clearInterval(ticker);
    if (isCurrent(run)) changeBusy(id, -1);
  }
}

function addMessage(run: number, leadId: string, from: ChatMessage["from"], text: string, followUp?: boolean) {
  mutate((state) => {
    const lead = state.leads.find((l) => l.id === leadId);
    if (!lead) return;
    lead.messages.push({ from, text, at: clock(), ts: now(), ...(followUp && { followUp }) });
    if (from === "buyer") {
      lead.followUps = 0;
      lead.bossReminded = false;
    }
  }, run);
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 160);

/** Simpan balasan ke papan; bila chat berasal dari WhatsApp/Telegram, kirim juga ke pembeli. */
async function deliver(run: number, leadId: string, from: "cs" | "human", text: string, followUp?: boolean) {
  if (!isCurrent(run)) return;
  addMessage(run, leadId, from, text, followUp);
  const lead = findLead(leadId);
  if (lead?.tg) {
    await sendTelegramText(lead.tg.chatId, text).catch((err) =>
      addLog(run, "sistem", `Gagal kirim Telegram ke ${lead.name}: ${errorText(err)}`),
    );
    return;
  }
  if (!lead?.wa) return;
  try {
    await sendWhatsAppText(lead.wa, text);
  } catch (err) {
    addLog(run, "sistem", `Gagal kirim WhatsApp ke ${lead.name}: ${errorText(err)}`);
  }
}

const findLead = (leadId: string) => getState().leads.find((l) => l.id === leadId);

/** Materi promosi dianggap siap tayang bila brosur disetujui dan (tidak ada klip video atau video juga disetujui). */
function isPromoReady(state: OfficeState): boolean {
  if (!state.listing || state.brochure?.status !== "approved") return false;
  return state.listing.clips.length === 0 || state.video?.status === "approved";
}

function baseTags(l: Listing): string[] {
  return [
    l.landArea ? `LT ${l.landArea} m²` : "",
    l.buildingArea ? `LB ${l.buildingArea} m²` : "",
    l.bedrooms ? `${l.bedrooms} KT` : "",
    l.bathrooms ? `${l.bathrooms} KM` : "",
    l.certificate,
    l.kpr ? "Bisa KPR" : "",
  ].filter(Boolean);
}

// ---------- Listing & divisi Kreatif ----------

export async function submitListing(input: ListingInput) {
  // Klip unggahan dibaca sebelum kantor direset; yang hilang/rusak dilewati, tanpa unggahan → klip contoh.
  const uploaded = (await Promise.all((input.clipIds ?? []).map((id) => getUpload(id)))).filter((c) => c !== undefined);
  const clips = uploaded.length > 0 ? uploaded.map(toVideoClip) : sampleClips;
  clearReplyQueue();
  const run = resetStore();

  /** Data URL unggahan disimpan di memori dan diganti URL pendek; path foto contoh dipakai apa adanya. */
  const store = (src: string): string | undefined => {
    const upload = src.match(/^data:(image\/[\w+.-]+);base64,(.+)$/);
    if (upload) {
      const id = randomUUID();
      photos().set(id, { mimeType: upload[1], data: Buffer.from(upload[2], "base64") });
      return `/api/office/photo/${id}`;
    }
    return samplePhotos.includes(src) ? src : undefined;
  };
  const stored = input.images.map((img) => ({ kind: img.kind, src: store(img.src) })).filter((img) => img.src !== undefined);
  const ofKind = (kind: ListingImage["kind"]) => stored.filter((img) => img.kind === kind).map((img) => img.src as string);
  const housePhotos = [...ofKind("foto"), ...ofKind("lainnya")];

  const { images: _images, clipIds: _clipIds, ...rest } = input; // eslint-disable-line @typescript-eslint/no-unused-vars
  const listing: Listing = {
    ...rest,
    photos: housePhotos.length > 0 ? housePhotos : [samplePhotos[0]],
    logo: ofKind("logo")[0],
    floorPlan: ofKind("denah")[0],
    clips,
  };
  mutate((state) => {
    state.listing = listing;
    if (listing.contactName) state.bossName = listing.contactName;
  }, run);
  setLastReportSlot(latestReportSlot(now(), getState().reportHour));
  ensureFollowUpTimer();
  addLog(run, "bos", `${getState().bossName} memasukkan listing: ${listing.title}${listing.price ? `, ${formatRupiahShort(listing.price)}` : " (tanpa harga)"}`);
  void createBrochure(run, {}).catch(() => {});
}

/** Simpan `item` sebagai satu-satunya persetujuan jenis tersebut (versi lama yang belum diputuskan dibuang). */
function pushApproval(state: OfficeState, item: Approval) {
  state.approvals = [...state.approvals.filter((a) => a.kind !== item.kind), item];
}

/**
 * Desainer Grafis menulis brief + judul + keunggulan + teks iklan lewat AI, lalu langsung merender 2 pilihan brosur PNG.
 * Editor Video baru mulai setelah brosur disetujui bos.
 */
async function createBrochure(
  run: number,
  opts: { focus?: string; feedback?: string; keepDesigns?: boolean },
) {
  const state = getState();
  const listing = state.listing;
  if (!listing) return;
  const current = state.brochure;
  // Brosur yang ditolak dibuat ulang dengan nomor versi yang sama.
  const version = current?.status === "draft" ? current.version : (current?.version ?? 0) + 1;
  const copyTask = opts.feedback
    ? `Merevisi brief & teks brosur v${version}`
    : opts.focus
      ? `Menyusun brief & teks brosur v${version} (fokus: ${opts.focus})`
      : `Menyusun brief & teks brosur v${version}`;
  addLog(run, "desainer", `Mulai ${copyTask.charAt(0).toLowerCase()}${copyTask.slice(1)}`);

  const copy = await work(run, "desainer", copyTask, () => runCreative(listing, opts));
  mutate((s) => {
    s.brief = { ...copy.brief, version, focus: opts.focus };
  }, run);
  addLog(run, "desainer", `Brief v${version}: "${copy.brief.message}" → merender 2 pilihan brosur`);

  // Revisi bos → desain & pilihan tetap, hanya isi yang ditulis ulang. Ditolak → 2 desain pengganti yang berbeda.
  const keep = opts.keepDesigns && current?.status === "draft" && current.options?.length;
  const options = keep ? current.options : pickDesigns(listing, version, current?.status === "draft" ? current.options : []);
  const brochure: Brochure = {
    id: randomUUID(),
    version,
    options,
    chosen: keep ? current.chosen : 0,
    headline: copy.headline,
    // Sorotan AI bisa sama dengan tag dasar (mis. "Bisa KPR"), jadi dibuang duplikatnya.
    tags: [
      ...new Map([...baseTags(listing), ...copy.highlights].map((tag) => [tag.toLowerCase(), tag] as const)).values(),
    ],
    focus: opts.focus,
    ads: copy.ads,
    salesCaption: listing.salesText,
    claims: copy.claims,
    status: "draft",
  };

  // Desainer merender kedua desain sekali agar kesalahan desain ketahuan sebelum diperiksa bos.
  await work(run, "desainer", `Merender 2 pilihan desain brosur v${version}`, async () => {
    for (let i = 0; i < options.length; i++) await (await renderBrochure(listing, brochure, state.bossName, i)).arrayBuffer();
  });
  mutate((s) => {
    s.brochure = brochure;
    const unverified = copy.claims.filter((c) => !c.fromNotes);
    pushApproval(s, {
      id: `brosur-${randomUUID()}`,
      from: "desainer",
      kind: "brosur",
      title: `Brosur v${version}: 2 pilihan desain siap diperiksa`,
      text: `${copy.headline} — plus ${copy.ads.length + (listing.salesText ? 1 : 0)} saran caption.${unverified.length ? ` Cek dulu klaim ini (tidak ada di catatan): ${unverified.map((c) => `"${c.text}"`).join(", ")}.` : ""} ${listing.clips.length > 0 ? "Pilih desain di panel Hasil Kerja, lalu setujui untuk lanjut ke Editor Video." : "Pilih desain di panel Hasil Kerja, lalu setujui agar iklan tayang."}`,
    });
  }, run);
  setAgent(run, "desainer", { status: "needs_approval", task: `Brosur v${version} menunggu pilihan & persetujuan` });
  addLog(run, "desainer", `Menyelesaikan Brosur v${version} (${options.map(designLabel).join(" / ")}) + ${copy.ads.length} saran caption → menunggu persetujuan`);
}

const designLabel = (d: BrochureDesign) =>
  `${BROCHURE_LAYOUTS.find((l) => l.id === d.layout)?.label ?? d.layout}, ${BROCHURE_PALETTES.find((p) => p.id === d.palette)?.label ?? d.palette}`;

/** Bos memberi arahan revisi langsung ke Desainer; brosur draft ditulis ulang dengan desain yang sama. */
export function reviseBrochure(text: string) {
  const run = currentRun();
  const { brochure, bossName } = getState();
  if (!brochure) throw new Error("Belum ada brosur.");
  if (brochure.status !== "draft") throw new Error("Brosur sudah tayang; revisi hanya bisa sebelum disetujui.");
  if (busyCount("desainer") > 0) throw new Error("Desainer masih mengerjakan brosur, tunggu sebentar.");
  mutate((s) => {
    s.approvals = s.approvals.filter((a) => a.kind !== "brosur");
  }, run);
  addLog(run, "bos", `${bossName} ke Desainer: "${text}"`);
  void createBrochure(run, { focus: brochure.focus, feedback: text, keepDesigns: true }).catch(() => {});
}

/** Sales memilih salah satu dari 2 desain. Hanya sebelum disetujui, agar iklan yang tayang tidak berubah. */
export function chooseBrochureDesign(option: number) {
  const run = currentRun();
  const { brochure, bossName } = getState();
  if (!brochure) throw new Error("Belum ada brosur.");
  if (brochure.status !== "draft") throw new Error("Brosur sudah tayang; desain hanya bisa dipilih sebelum disetujui.");
  const design = brochure.options?.[option];
  if (!design) throw new Error("Pilihan desain tidak ada.");
  if (brochure.chosen === option) return;
  mutate((s) => {
    if (s.brochure) s.brochure.chosen = option;
  }, run);
  addLog(run, "bos", `${bossName} memilih desain ${option + 1} (${designLabel(design)}) untuk Brosur v${brochure.version}`);
}

/** `feedback` diisi bila bos menolak: versi tetap sama, susunan dibuat berbeda. */
async function editVideo(run: number, opts: { feedback?: string }) {
  const state = getState();
  const { listing, brief } = state;
  if (!listing || !brief) return;
  if (listing.clips.length === 0) {
    setAgent(run, "video", { status: "idle", task: "Tidak ada klip video untuk diedit" });
    return;
  }
  const current = state.video;
  const version = opts.feedback && current ? current.version : (current?.version ?? 0) + 1;
  addLog(run, "video", `Menonton cuplikan ${listing.clips.length} klip untuk video v${version}`);

  // Peta disiapkan bersamaan dengan kerja AI. Gagal/lama → adegan lokasi memakai infografis.
  const mapJob = Promise.race([
    prepareMap(listing.location, listing.geo),
    sleep(MAP_TIMEOUT_MS).then(() => undefined),
  ]).catch(() => undefined);
  const ai = await work(run, "video", `Menonton ${listing.clips.length} klip & menyusun video v${version}`, () =>
    runVideoEditor(listing, brief, { ...opts, brochure: state.brochure }),
  );
  const map = await mapJob;
  if (!map) addLog(run, "video", `Peta ${listing.location} tidak tersedia → adegan lokasi memakai infografis`);
  const built = buildVideoPlan(listing, brief, ai, map);
  addLog(run, "video", `Konsep video: ${VIDEO_CONCEPTS[built.concept].label}${ai.alasan ? ` — ${ai.alasan}` : ""}`);
  const clipNotes = built.clipNotes;
  const plan = fitPlanToVoice(await recordVoice(run, built.plan, version), listing.clips);
  const voiced = plan.scenes.some((s) => s.vo?.src);
  const seconds = planSeconds(plan);
  const opening = plan.scenes.find((s) => s.kind === "pembuka");
  if (clipNotes.length > 0) {
    addLog(run, "video", `Mengenali klip: ${clipNotes.map((n) => n.replace(/^Klip \d+: /, "")).join(", ")}`);
  }
  mutate((s) => {
    s.video = { id: randomUUID(), version, plan, clipNotes, status: "draft" };
    pushApproval(s, {
      id: `video-${randomUUID()}`,
      from: "video",
      kind: "video",
      title: `Video v${version} siap diperiksa`,
      text: `${opening?.kind === "pembuka" ? `${opening.headline} — ` : ""}${seconds} detik, ${plan.scenes.length} adegan${voiced ? ", dengan VO narator" : ""}. Putar di panel Hasil Kerja, tab Video.`,
    });
  }, run);
  setAgent(run, "video", { status: "needs_approval", task: `Video v${version} (${seconds} detik) menunggu persetujuan` });
  addLog(run, "video", `Menyelesaikan Video v${version}: ${seconds} detik, ${plan.scenes.length} adegan → menunggu persetujuan`);
}

/** Rekam VO semua adegan sekaligus. Gagal → video tetap jadi tanpa suara. */
async function recordVoice(run: number, plan: VideoPlan, version: number): Promise<VideoPlan> {
  const lines = plan.scenes.filter((s) => s.vo?.text).length;
  if (lines === 0) return plan;
  if (!ttsEnabled()) {
    addLog(run, "video", "VO dilewati: GEMINI_API_KEY belum diisi di .env.local");
    return plan;
  }
  addLog(run, "video", `Narator merekam VO ${lines} baris untuk video v${version}`);
  try {
    const scenes = await work(run, "video", `Merekam VO narator (${lines} baris)`, async () => {
      const voiced = plan.scenes.filter((s) => s.vo?.text);
      const takes = await speakLines(voiced.map((s) => ({ text: s.vo!.text, style: VO_TONE[s.kind] })));
      return plan.scenes.map((scene) => {
        const i = voiced.indexOf(scene);
        if (i < 0) return scene;
        const id = randomUUID();
        audio().set(id, takes[i].wav);
        return { ...scene, vo: { text: scene.vo!.text, src: `/api/office/audio/${id}`, seconds: takes[i].seconds } };
      });
    });
    return { ...plan, scenes };
  } catch {
    addLog(run, "video", "VO gagal direkam → video dibuat tanpa suara");
    return plan;
  }
}

// ---------- Persetujuan bos ----------

export function decide(approvalId: string, approved: boolean, feedback?: string) {
  const run = currentRun();
  const state = getState();
  const approval = state.approvals.find((a) => a.id === approvalId);
  if (!approval) return;
  mutate((s) => {
    s.approvals = s.approvals.filter((a) => a.id !== approvalId);
  }, run);
  const boss = state.bossName;
  const note = feedback?.trim();

  if (approval.kind === "brosur") {
    const brochure = state.brochure;
    if (!brochure) return;
    if (!approved) {
      addLog(
        run,
        "bos",
        `${boss} menolak Brosur v${brochure.version}${note ? ` ("${note}")` : ""} → Desainer merevisi`,
      );
      void createBrochure(run, {
        focus: brochure.focus,
        feedback: note
          ? `Bos menolak versi sebelumnya dan meminta revisi: "${note}". Perbaiki sesuai catatan bos di atas.`
          : "Bos menolak versi sebelumnya. Buat headline dan teks iklan dengan pendekatan yang berbeda.",
      }).catch(() => {});
      return;
    }
    const hasClips = (state.listing?.clips.length ?? 0) > 0;
    mutate((s) => {
      if (s.brochure) s.brochure.status = "approved";
    }, run);
    setAgent(run, "desainer", {
      status: "done",
      task: hasClips ? `Brosur v${brochure.version} disetujui` : `Brosur v${brochure.version} tayang`,
    });
    if (adsEnabled()) {
      addLog(
        run,
        "bos",
        `${boss} menyetujui Brosur v${brochure.version} → diunggah ke Meta Ads (PAUSED)${hasClips ? " & diteruskan ke Editor Video" : ""}`,
      );
      void publishAds(run).catch(() => {});
    } else {
      addLog(
        run,
        "bos",
        hasClips
          ? `${boss} menyetujui Brosur v${brochure.version} → diteruskan ke Editor Video`
          : `${boss} menyetujui Brosur v${brochure.version} → iklan dianggap tayang (tanpa klip video)`,
      );
    }
    void editVideo(run, {}).catch(() => {});
    if (brochure.version === 1 && !hasClips) {
      void startSimulation(run).catch(() => {});
    }
    return;
  }

  if (approval.kind === "video") {
    const video = state.video;
    if (!video) return;
    if (!approved) {
      addLog(
        run,
        "bos",
        `${boss} menolak Video v${video.version}${note ? ` ("${note}")` : ""} → Editor Video merevisi`,
      );
      void editVideo(run, {
        feedback: note
          ? `Bos menolak versi sebelumnya dan meminta revisi: "${note}". Perbaiki sesuai catatan bos di atas.`
          : "Bos menolak versi sebelumnya. Pilih klip pembuka, urutan, dan label yang berbeda.",
      }).catch(() => {});
      return;
    }
    mutate((s) => {
      if (s.video) s.video.status = "approved";
    }, run);
    setAgent(run, "video", { status: "done", task: `Video v${video.version} tayang` });
    const brochureApproved = getState().brochure?.status === "approved";
    addLog(
      run,
      "bos",
      brochureApproved
        ? `${boss} menyetujui Video v${video.version} → brosur & video tayang`
        : `${boss} menyetujui Video v${video.version} → menunggu brosur disetujui`,
    );
    if (video.version === 1 && brochureApproved) {
      void startSimulation(run).catch(() => {});
    }
    return;
  }

  if (approval.kind === "iklan") {
    void decideAds(run, approved).catch(() => {});
  }
}

// ---------- Meta Ads ----------

/** Brosur yang disetujui → iklan Click-to-WhatsApp berstatus PAUSED, lalu minta izin bos untuk tayang. */
async function publishAds(run: number) {
  const state = getState();
  const { listing, brochure, bossName } = state;
  if (!listing || !brochure) return;
  const result = await work(run, "desainer", `Mengunggah iklan v${brochure.version} ke Meta Ads`, async () => {
    const campaign =
      state.metaAds ?? (await createCampaign(`${listing.title} · ${listing.location}`, listing.location));
    const png = await (await renderBrochure(listing, brochure, bossName)).arrayBuffer();
    // Satu iklan per caption: caption asli sales + caption AI.
    const captions = [brochure.salesCaption, ...brochure.ads].filter((t): t is string => Boolean(t));
    const adIds = await createAds(campaign.adSetId, {
      name: `${listing.title} v${brochure.version}`,
      png,
      headline: brochure.headline,
      description: `${listing.location}${listing.price ? ` · ${formatRupiahShort(listing.price)}` : " · Hubungi kami"}`,
      texts: captions.length > 0 ? captions : [brochure.headline],
      greeting: `Halo! Terima kasih sudah tertarik dengan ${listing.title}. Ada yang bisa kami bantu?`,
      autofill: `Halo, saya tertarik dengan ${listing.title} di ${listing.location}. Boleh info lebih lanjut?`,
    });
    return { campaign, adIds };
  });
  const { campaign, adIds } = result;
  mutate((s) => {
    s.metaAds = {
      campaignId: campaign.campaignId,
      adSetId: campaign.adSetId,
      area: campaign.area,
      url: campaign.url,
      version: brochure.version,
      status: s.metaAds?.status ?? "paused",
      liveAdIds: s.metaAds?.liveAdIds ?? [],
      pendingAdIds: adIds,
    };
    pushApproval(s, {
      id: `iklan-${randomUUID()}`,
      from: "desainer",
      kind: "iklan",
      title: `Iklan Meta v${brochure.version} siap tayang`,
      text:
        `${adIds.length} variasi iklan Click-to-WhatsApp sudah dibuat di Meta (status PAUSED). Area ${campaign.area}, ` +
        `anggaran ${formatRupiah(adsDailyBudget())}/hari. Setujui untuk menayangkan; biaya iklan mulai berjalan setelah lolos review Meta.`,
    });
  }, run);
  setAgent(run, "desainer", { status: "needs_approval", task: `Iklan Meta v${brochure.version} menunggu izin tayang` });
  addLog(run, "desainer", `${adIds.length} iklan v${brochure.version} dibuat di Meta Ads (PAUSED) → menunggu izin tayang`);
}

async function decideAds(run: number, approved: boolean) {
  const ads = getState().metaAds;
  const boss = getState().bossName;
  if (!ads || ads.pendingAdIds.length === 0) return;
  if (!approved) {
    addLog(run, "bos", `${boss} menunda iklan Meta v${ads.version} → tetap PAUSED, tidak ada biaya`);
    setAgent(run, "desainer", { status: "done", task: `Iklan Meta v${ads.version} ditunda` });
    return;
  }
  await work(run, "desainer", `Menayangkan iklan Meta v${ads.version}`, async () => {
    await setStatus([ads.campaignId, ads.adSetId, ...ads.pendingAdIds], "ACTIVE");
    if (ads.liveAdIds.length > 0) await setStatus(ads.liveAdIds, "PAUSED");
  });
  mutate((s) => {
    if (!s.metaAds) return;
    s.metaAds.status = "active";
    s.metaAds.liveAdIds = s.metaAds.pendingAdIds;
    s.metaAds.pendingAdIds = [];
  }, run);
  setAgent(run, "desainer", { status: "done", task: `Iklan Meta v${ads.version} tayang` });
  addLog(run, "bos", `${boss} menyetujui iklan Meta v${ads.version} → dikirim ke review Meta lalu tayang otomatis`);
}

// ---------- Chat pembeli ----------

function csOnline(run: number) {
  if (busyCount("cs") === 0) {
    setAgent(run, "cs", { status: "online", task: `Melayani ${getState().leads.length} chat` });
  }
}

async function csReply(run: number, leadId: string): Promise<boolean> {
  const state = getState();
  const lead = findLead(leadId);
  if (!lead || !state.listing || lead.messages.at(-1)?.from !== "buyer") return false;
  if (lead.tg) void sendTyping(lead.tg.chatId);
  const seen = lead.messages.length;
  try {
    const result = await work(run, "cs", `Membalas ${lead.name}`, () =>
      runCs(state.listing!, structuredClone(lead), state.bossName),
    );
    // Ada pesan baru (dari pembeli atau balasan langsung sales) selama AI menulis: batalkan balasan basi ini.
    const current = findLead(leadId);
    if (!isCurrent(run) || !current || current.messages.length !== seen) return false;
    await deliver(run, leadId, "cs", result.reply);
    if (result.escalate) {
      mutate((s) => {
        const l = s.leads.find((x) => x.id === leadId);
        if (l) l.needsHuman = true;
      }, run);
      addLog(run, "cs", `Membalas ${lead.name} & meneruskan ke ${state.bossName}`);
      void notifySales(run, leadId, `🙋 ${lead.name} perlu dibalas langsung oleh ${state.bossName}`, "human");
    } else {
      addLog(run, "cs", `Membalas ${lead.name}`);
    }
    return true;
  } catch {
    // AI gagal: pembeli tetap dapat balasan sopan dan chat diteruskan ke bos, agar tidak terasa dicuekin.
    const current = findLead(leadId);
    if (!isCurrent(run) || !current || current.messages.length !== seen) return false;
    await deliver(run, leadId, "cs", "Sebentar ya, saya cek dulu, nanti langsung saya balas.");
    mutate((s) => {
      const l = s.leads.find((x) => x.id === leadId);
      if (l) l.needsHuman = true;
    }, run);
    addLog(run, "cs", `Balasan cadangan dikirim ke ${lead.name} → diteruskan ke ${state.bossName}`);
    void notifySales(run, leadId, `⚠️ Agen CS gagal membalas ${lead.name}, mohon dibalas langsung`, "human");
    return true;
  } finally {
    csOnline(run);
  }
}

async function qualify(run: number, leadId: string) {
  const state = getState();
  const lead = findLead(leadId);
  if (!lead || !state.listing) return;
  try {
    const result = await work(run, "kualifikasi", `Menilai ${lead.name}`, () =>
      runQualify(state.listing!, structuredClone(lead), state.bossName),
    );
    const becameHot = result.label === "panas" && lead.label !== "panas";
    mutate((s) => {
      const l = s.leads.find((x) => x.id === leadId);
      if (!l) return;
      Object.assign(l, result);
      if (becameHot) s.notifications.push({ id: `notif-${randomUUID()}`, leadId, text: `${l.name}: ${result.reason}` });
    }, run);
    addLog(
      run,
      "kualifikasi",
      `${lead.name} = ${LEAD_LABEL_TEXT[result.label].toUpperCase()}${becameHot ? ` → notifikasi dikirim ke ${state.bossName}` : ""}`,
    );
    if (becameHot) void notifySales(run, leadId, `🔥 Lead prioritas: ${lead.name}\n${result.reason}`, "hot");
  } catch {
    // Kegagalan sudah dicatat di log oleh work().
  } finally {
    if (busyCount("kualifikasi") === 0) {
      const leads = getState().leads.filter((l) => l.label);
      const count = (label: LeadLabel) => leads.filter((l) => l.label === label).length;
      const unclear = count("belum_cukup_info");
      setAgent(run, "kualifikasi", {
        status: "done",
        task: `Menilai ${leads.length} lead: ${count("panas")} prioritas, ${count("hangat")} potensial, ${count("dingin")} kurang cocok${unclear > 0 ? `, ${unclear} baru masuk` : ""}`,
      });
    }
  }
}

async function runBuyer(run: number, script: BuyerScript) {
  mutate((s) => {
    s.leads.push({ id: script.id, name: script.name, summary: "Chat baru masuk", messages: [] });
  }, run);
  for (const [i, text] of script.messages.entries()) {
    if (i > 0) await sleep(1800);
    if (!isCurrent(run)) return;
    addMessage(run, script.id, "buyer", text);
    await csReply(run, script.id);
  }
  await qualify(run, script.id);
}

async function startSimulation(run: number) {
  const listing = getState().listing;
  if (!listing) return;
  setAgent(run, "cs", { status: "online", task: "Menunggu chat masuk" });
  addLog(
    run,
    "sistem",
    listing.clips.length > 0
      ? "Brosur & video disetujui → calon pembeli mulai chat (simulasi)"
      : "Brosur disetujui → calon pembeli mulai chat (simulasi)",
  );
  ensureFollowUpTimer();
  await Promise.all(buyerScripts(listing).map((script, i) => sleep(1500 + i * 2500).then(() => runBuyer(run, script))));
  if (!isCurrent(run)) return;
  await sleep(1000);
  await makeReport(run, "simulasi").catch(() => {});
}

const LABEL_EMOJI: Record<LeadLabel, string> = {
  panas: "🔥",
  hangat: "☀️",
  dingin: "❄️",
  belum_cukup_info: "❔",
};

function reportText(report: SalesReport, title: string): string {
  const { counts } = report;
  const unclear = counts.belum_cukup_info ?? 0;
  return [
    `📊 Laporan Agen Manajer (${report.at})`,
    title,
    `${report.total} chat: 🔥 ${counts.panas} prioritas · ☀️ ${counts.hangat} potensial · ❄️ ${counts.dingin} kurang cocok${unclear > 0 ? ` · ❔ ${unclear} baru masuk` : ""}`,
    report.summary && `\n${report.summary}`,
    report.priorities.length > 0 &&
      `\n📞 Hubungi hari ini:\n${report.priorities
        .map((p, i) => `${i + 1}. ${p.name}${p.label ? ` ${LABEL_EMOJI[p.label]}` : ""} — ${p.action}`)
        .join("\n")}`,
    report.objections.length > 0 && `\n❓ Paling sering ditanyakan:\n${report.objections.map((o) => `• ${o}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

const formatReportHour = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** Timestamp jadwal laporan harian (pukul `hour`:00 waktu lokal) terakhir yang sudah lewat <= `ts`. */
function latestReportSlot(ts: number, hour: number): number {
  const d = new Date(ts);
  const slot = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, 0, 0, 0).getTime();
  return ts >= slot ? slot : slot - DAY_MS;
}

/** Agen Manajer menyusun laporan harian untuk sales, lalu mengirimkannya ke Telegram sales bila tersambung. */
async function makeReport(run: number, trigger: ReportTrigger = "manual"): Promise<SalesReport | undefined> {
  const state = getState();
  const leads = state.leads.filter((l) => l.messages.some((m) => m.from === "buyer"));
  if (!state.listing || leads.length === 0) return undefined;
  const withIdle = leads.map((lead) => ({
    ...structuredClone(lead),
    idleDays: Math.floor((now() - (lead.messages.at(-1)?.ts ?? now())) / DAY_MS),
  }));
  const result = await work(run, "manajer", `Menyusun laporan harian dari ${leads.length} chat`, () =>
    runReport(state.listing!, withIdle, state.bossName),
  );
  const count = (label: LeadLabel) => leads.filter((l) => l.label === label).length;
  const report: SalesReport = {
    id: randomUUID(),
    at: clock(),
    trigger,
    total: leads.length,
    counts: {
      panas: count("panas"),
      hangat: count("hangat"),
      dingin: count("dingin"),
      belum_cukup_info: count("belum_cukup_info"),
    },
    summary: result.summary,
    priorities: result.priorities.map((p) => {
      const lead = leads.find((l) => l.id === p.leadId)!;
      return { ...p, name: lead.name, label: lead.label };
    }),
    objections: result.objections,
  };
  const hourText = formatReportHour(state.reportHour);
  if (lastReportSlot() === undefined || trigger === "jadwal") {
    setLastReportSlot(latestReportSlot(now(), state.reportHour));
  }
  mutate((s) => {
    s.report = report;
    s.reports = [...(s.reports ?? []), report].slice(-20);
  }, run);
  setAgent(run, "manajer", {
    status: "done",
    task: `Laporan (${report.at}): ${report.priorities.length} pembeli perlu dihubungi · jadwal ${hourText}`,
  });
  addLog(
    run,
    "manajer",
    trigger === "jadwal"
      ? `Laporan harian terjadwal (${hourText}): ${report.priorities.length} pembeli perlu dihubungi hari ini`
      : `Laporan harian: ${report.priorities.length} pembeli perlu dihubungi hari ini`,
  );
  const chatId = telegramEnabled() ? salesChatId() : undefined;
  if (chatId) {
    await sendTelegramText(chatId, reportText(report, state.listing.title)).catch((err) =>
      addLog(run, "sistem", `Gagal kirim laporan ke Telegram: ${errorText(err)}`),
    );
  }
  return report;
}

/** Bos meminta laporan terbaru (tombol dashboard atau /laporan di Telegram). */
export async function createReport() {
  const run = currentRun();
  if (!getState().listing) throw new Error("Isi listing dulu.");
  if (!getState().leads.some((l) => l.messages.some((m) => m.from === "buyer"))) {
    throw new Error("Belum ada chat pembeli untuk dilaporkan.");
  }
  if (busyCount("manajer") > 0) throw new Error("Agen Manajer sedang bekerja, coba sebentar lagi.");
  addLog(run, "bos", `${getState().bossName} meminta laporan terbaru`);
  await makeReport(run, "manual");
}

const STOP_WORDS = /^\s*(stop|berhenti|unsubscribe)\s*[.!]*\s*$/i;

/** Jeda sebelum Agen CS membalas, agar pesan beruntun dari pembeli dijawab sekaligus dalam satu balasan. */
const REPLY_DELAY_MS = 2_500;
const replyQueue = new Map<string, { timer?: ReturnType<typeof setTimeout>; running: boolean; again: boolean }>();

function cancelReply(leadId: string) {
  const q = replyQueue.get(leadId);
  if (!q) return;
  clearTimeout(q.timer);
  q.timer = undefined;
  q.again = false;
  if (!q.running) replyQueue.delete(leadId);
}

function clearReplyQueue() {
  for (const q of replyQueue.values()) clearTimeout(q.timer);
  replyQueue.clear();
}

function scheduleReply(run: number, leadId: string) {
  const q = replyQueue.get(leadId) ?? { running: false, again: false };
  replyQueue.set(leadId, q);
  clearTimeout(q.timer);
  q.again = false;
  q.timer = setTimeout(() => void flushReply(run, leadId), REPLY_DELAY_MS);
}

async function flushReply(run: number, leadId: string) {
  const q = replyQueue.get(leadId);
  if (!q) return;
  q.timer = undefined;
  if (!isCurrent(run)) {
    if (!q.running) replyQueue.delete(leadId);
    return;
  }
  if (q.running) {
    q.again = true;
    return;
  }
  q.running = true;
  try {
    const replied = await csReply(run, leadId);
    if (replied && isCurrent(run)) await qualify(run, leadId);
  } finally {
    q.running = false;
    if (!isCurrent(run)) {
      replyQueue.delete(leadId);
    } else if (q.timer) {
      // Sudah ada timer debounce baru dari pesan berikutnya; tunggu timer itu agar tidak membalas ganda.
      q.again = false;
    } else if (q.again) {
      q.again = false;
      void flushReply(run, leadId);
    } else {
      replyQueue.delete(leadId);
    }
  }
}

/** Pesan pembeli masuk (live, WhatsApp, atau Telegram) → Agen CS membalas, lalu Agen Kualifikasi menilai. */
function buyerSays(run: number, leadId: string, text: string) {
  ensureFollowUpTimer();
  addMessage(run, leadId, "buyer", text);
  if (STOP_WORDS.test(text)) {
    cancelReply(leadId);
    mutate((s) => {
      const l = s.leads.find((x) => x.id === leadId);
      if (l) l.optedOut = true;
    }, run);
    addLog(run, "cs", `${findLead(leadId)?.name} minta berhenti dihubungi → follow-up dimatikan`);
    void deliver(run, leadId, "cs", "Siap, tidak saya chat lagi ya. Makasih banyak!");
    return;
  }
  mutate((s) => {
    const l = s.leads.find((x) => x.id === leadId);
    if (l?.optedOut) l.optedOut = false;
  }, run);
  const tg = findLead(leadId)?.tg;
  if (tg) void sendTyping(tg.chatId);
  scheduleReply(run, leadId);
}

/** Presenter mengetik sebagai pembeli. Tanpa `leadId` = membuka chat baru. Mengembalikan id chat. */
export function liveBuyerMessage(input: { leadId?: string; name?: string; text: string }): string {
  const run = currentRun();
  const state = getState();
  if (!state.listing) throw new Error("Isi listing dulu.");
  if (!isPromoReady(state)) {
    throw new Error("Materi promosi sedang disiapkan. Setujui brosur & video dulu sebelum memulai chat.");
  }
  let leadId = input.leadId;
  if (!leadId || !findLead(leadId)) {
    leadId = `live-${randomUUID().slice(0, 8)}`;
    const name = input.name?.trim() || "Pembeli Live";
    mutate((s) => {
      s.leads.push({ id: leadId!, name, summary: "Chat live", messages: [], live: true });
    }, run);
    addLog(run, "sistem", `Chat baru masuk dari ${name} (live)`);
  }
  buyerSays(run, leadId, input.text);
  return leadId;
}

const MEDIA_LABEL: Record<string, string> = {
  image: "gambar",
  audio: "pesan suara",
  video: "video",
  document: "dokumen",
  sticker: "stiker",
  location: "lokasi",
  contacts: "kontak",
};

/** Pesan dari webhook WhatsApp Cloud API. */
export function receiveWhatsApp(msg: IncomingWhatsApp) {
  const run = currentRun();
  const state = getState();
  if (!state.listing) {
    addLog(run, "sistem", `Pesan WhatsApp dari ${msg.name} belum dibalas: belum ada listing aktif`);
    return;
  }
  if (!isPromoReady(state)) {
    void sendWhatsAppText(
      { waId: msg.waId, userId: msg.userId },
      "Halo! Materi promosi untuk properti ini sedang disiapkan. Mohon tunggu sebentar ya, kami akan segera melayani Anda.",
    ).catch((err) => addLog(run, "sistem", `Gagal kirim WhatsApp ke ${msg.name}: ${errorText(err)}`));
    addLog(run, "sistem", `Pesan WhatsApp dari ${msg.name} belum diproses CS: menunggu brosur & video disetujui`);
    return;
  }
  let leadId = state.leads.find(
    (l) => l.wa && ((msg.userId && l.wa.userId === msg.userId) || (msg.waId && l.wa.waId === msg.waId)),
  )?.id;
  if (!leadId) {
    leadId = `wa-${randomUUID().slice(0, 8)}`;
    const id = leadId;
    mutate((s) => {
      s.leads.push({
        id,
        name: msg.name.slice(0, 40),
        summary: msg.fromAd ? "Dari iklan Meta" : "Chat WhatsApp",
        messages: [],
        wa: { waId: msg.waId, userId: msg.userId },
      });
    }, run);
    addLog(run, "sistem", `Chat WhatsApp baru dari ${msg.name}${msg.fromAd ? " (klik iklan)" : ""}`);
  } else {
    const id = leadId;
    mutate((s) => {
      const lead = s.leads.find((l) => l.id === id);
      if (lead?.wa) lead.wa = { waId: msg.waId ?? lead.wa.waId, userId: msg.userId ?? lead.wa.userId };
    }, run);
  }

  const text = msg.text?.trim();
  if (!text) {
    const label = MEDIA_LABEL[msg.kind] ?? msg.kind;
    addMessage(run, leadId, "buyer", `[mengirim ${label}]`);
    const id = leadId;
    mutate((s) => {
      const l = s.leads.find((x) => x.id === id);
      if (l) l.needsHuman = true;
    }, run);
    void deliver(run, id, "cs", "Sebentar ya, saya cek dulu kirimannya, nanti saya kabari.");
    addLog(run, "cs", `${msg.name} mengirim ${label} → diteruskan ke ${state.bossName}`);
    void notifySales(run, id, `📎 ${msg.name} mengirim ${label} lewat WhatsApp, perlu dicek ${state.bossName}`, "human");
    return;
  }
  buyerSays(run, leadId, text.slice(0, 1000));
}

/** Bos membalas langsung chat yang diteruskan Agen CS. */
export function bossMessage(leadId: string, text: string) {
  const run = currentRun();
  const lead = findLead(leadId);
  if (!lead) return;
  cancelReply(leadId);
  mutate((s) => {
    const l = s.leads.find((x) => x.id === leadId);
    if (l) l.needsHuman = false;
  }, run);
  addLog(run, "bos", `${getState().bossName} membalas ${lead.name} langsung`);
  void deliver(run, leadId, "human", text);
}

// ---------- Telegram (demo) ----------

const tgGlobal = globalThis as unknown as {
  /** Chat Telegram milik sales, diketahui setelah sales mengirim pesan ke bot */
  tgSalesChat?: number;
  /** ID pesan notifikasi di chat sales → lead, agar sales cukup me-reply notifikasi untuk membalas pembeli */
  tgThreads?: Map<number, string>;
  tgLastError?: string;
  tgSalesWarned?: number;
};
const tgThreads = () => (tgGlobal.tgThreads ??= new Map());

function salesChatId(): number | undefined {
  const setting = (process.env.TELEGRAM_SALES ?? "").trim();
  return /^\d+$/.test(setting) ? Number(setting) : tgGlobal.tgSalesChat;
}

/**
 * Kirim notifikasi ke Telegram sales. Sales bisa me-reply pesan ini untuk membalas pembeli.
 * Pembeli simulasi berskrip hanya memicu notifikasi lead panas, agar HP sales tidak dibanjiri.
 */
async function notifySales(run: number, leadId: string, title: string, kind: "hot" | "human") {
  if (!telegramEnabled() || !process.env.TELEGRAM_SALES?.trim()) return;
  const target = findLead(leadId);
  const scripted = target && !target.tg && !target.wa && !target.live;
  if (scripted && kind !== "hot") return;
  const chatId = salesChatId();
  if (!chatId) {
    if (tgGlobal.tgSalesWarned !== run) {
      tgGlobal.tgSalesWarned = run;
      addLog(run, "sistem", "Notifikasi Telegram belum terkirim: kirim /start dari akun sales ke bot dulu");
    }
    return;
  }
  const lead = findLead(leadId);
  const lastBuyer = lead?.messages.findLast((m) => m.from === "buyer");
  const text = [
    title,
    lastBuyer && `\n💬 ${lead!.name}: "${lastBuyer.text}"`,
    "\n↩️ Reply pesan ini untuk membalas pembeli langsung.",
  ]
    .filter(Boolean)
    .join("\n");
  try {
    const sent = await sendTelegramText(chatId, text);
    tgThreads().set(sent.message_id, leadId);
    if (tgThreads().size > 500) tgThreads().delete(tgThreads().keys().next().value!);
  } catch (err) {
    addLog(run, "sistem", `Gagal kirim notifikasi Telegram: ${errorText(err)}`);
  }
}

const TG_MEDIA: [keyof TelegramMessage, string][] = [
  ["photo", "gambar"],
  ["voice", "pesan suara"],
  ["audio", "audio"],
  ["video", "video"],
  ["video_note", "video"],
  ["document", "dokumen"],
  ["sticker", "stiker"],
  ["location", "lokasi"],
  ["contact", "kontak"],
];

/** Pesan dari akun sales: reply notifikasi = membalas pembeli. */
function salesTelegram(msg: TelegramMessage) {
  tgGlobal.tgSalesChat = msg.chat.id;
  const reply = (text: string) => void sendTelegramText(msg.chat.id, text).catch(() => {});
  if (msg.text?.startsWith("/start")) {
    reply(
      `✅ Akun sales tersambung (ID ${msg.from?.id}).\n` +
        "Notifikasi lead prioritas dan chat yang perlu dibalas akan masuk ke sini. Reply notifikasinya untuk membalas pembeli.\n" +
        "Ketik /laporan untuk minta laporan harian dari Agen Manajer.",
    );
    addLog(currentRun(), "sistem", "Akun Telegram sales tersambung untuk notifikasi");
    return;
  }
  if (msg.text?.startsWith("/laporan")) {
    reply("⏳ Agen Manajer sedang menyusun laporan…");
    // Laporan dikirim ke chat ini oleh makeReport; di sini cukup kabarkan bila gagal.
    createReport().catch((err) => reply(`Laporan belum bisa dibuat: ${errorText(err)}`));
    return;
  }
  const leadId = msg.reply_to_message && tgThreads().get(msg.reply_to_message.message_id);
  if (!leadId) {
    reply("Untuk membalas pembeli, reply (balas) salah satu notifikasi dari bot ini.");
    return;
  }
  const lead = findLead(leadId);
  if (!lead) {
    reply("Chat ini sudah tidak ada (demo di-reset).");
    return;
  }
  if (!msg.text?.trim()) {
    reply("Saat ini hanya balasan teks yang bisa diteruskan ke pembeli.");
    return;
  }
  bossMessage(leadId, msg.text.trim().slice(0, 1000));
  reply(`✅ Terkirim ke ${lead.name}`);
}

/** Pesan dari bot Telegram: pembeli → Agen CS, akun sales → balasan bos. */
function receiveTelegram(msg: TelegramMessage) {
  if (msg.chat.type !== "private" || msg.from?.is_bot) return;
  if (isSalesAccount(msg.from)) {
    salesTelegram(msg);
    return;
  }
  const run = currentRun();
  const state = getState();
  const name = fullName(msg.from).slice(0, 40);
  if (!state.listing) {
    void sendTelegramText(msg.chat.id, "Halo! Maaf, saat ini belum ada rumah yang sedang dipasarkan.").catch(() => {});
    addLog(run, "sistem", `Pesan Telegram dari ${name} belum dibalas: belum ada listing aktif`);
    return;
  }
  if (!isPromoReady(state)) {
    void sendTelegramText(
      msg.chat.id,
      "Halo! Materi promosi untuk properti ini sedang disiapkan. Mohon tunggu sebentar ya, kami akan segera melayani Anda.",
    ).catch(() => {});
    addLog(run, "sistem", `Pesan Telegram dari ${name} belum diproses CS: menunggu brosur & video disetujui`);
    return;
  }

  let leadId = state.leads.find((l) => l.tg?.chatId === msg.chat.id)?.id;
  if (!leadId) {
    const id = `tg-${randomUUID().slice(0, 8)}`;
    leadId = id;
    mutate((s) => {
      s.leads.push({ id, name, summary: "Chat Telegram", messages: [], tg: { chatId: msg.chat.id } });
    }, run);
    addLog(run, "sistem", `Chat Telegram baru dari ${name}`);
  }

  const text = msg.text?.trim();
  if (text?.startsWith("/start")) {
    void deliver(
      run,
      leadId,
      "cs",
      `Halo ${name}, saya ${state.bossName}. Ada yang mau ditanyakan soal ${state.listing.title} di ${state.listing.location}?`,
    );
    return;
  }
  if (!text) {
    const label = TG_MEDIA.find(([key]) => msg[key] !== undefined)?.[1] ?? "pesan";
    const id = leadId;
    addMessage(run, id, "buyer", `[mengirim ${label}]${msg.caption ? ` ${msg.caption}` : ""}`);
    mutate((s) => {
      const l = s.leads.find((x) => x.id === id);
      if (l) l.needsHuman = true;
    }, run);
    void deliver(run, id, "cs", "Sebentar ya, saya cek dulu kirimannya, nanti saya kabari.");
    addLog(run, "cs", `${name} mengirim ${label} → diteruskan ke ${state.bossName}`);
    void notifySales(run, id, `📎 ${name} mengirim ${label}, perlu dicek ${state.bossName}`, "human");
    return;
  }
  buyerSays(run, leadId, text.slice(0, 1000));
}

function onTelegramError(err: unknown) {
  const message = errorText(err);
  if (message === tgGlobal.tgLastError) return;
  tgGlobal.tgLastError = message;
  addLog(currentRun(), "sistem", `Bot Telegram bermasalah: ${message}`);
}

// Saat modul reload di dev, langsung arahkan poller yang sudah berjalan ke handler terbaru.
refreshTelegramHandler(receiveTelegram, onTelegramError);

/** Nyalakan bot Telegram bila TELEGRAM_BOT_TOKEN diisi. Dipanggil saat dashboard dibuka. */
export function ensureTelegram() {
  startTelegramPolling({
    onMessage: receiveTelegram,
    onError: onTelegramError,
    onReady: (username) => {
      tgGlobal.tgLastError = undefined;
      mutate((s) => {
        s.integrations.telegram = true;
        s.integrations.telegramBot = username;
      });
      addLog(currentRun(), "sistem", `Bot Telegram @${username} aktif`);
    },
  });
}

// ---------- Follow-up otomatis ----------

const DAY_MS = 86_400_000;
/** Lama pembeli tidak membalas sebelum Agen CS menindaklanjuti. Lead dingin tidak di-follow-up. */
const FOLLOW_UP_AFTER_DAYS: Partial<Record<LeadLabel, number>> = { panas: 1, hangat: 3 };
const MAX_FOLLOW_UPS = 2;
/** Di luar jendela ini WhatsApp hanya mengizinkan pesan template. */
const WA_WINDOW_MS = DAY_MS;

const followUpBusy = new Set<string>();
const templateWarned = new Set<string>();
const timers = globalThis as unknown as { followUpTimer?: ReturnType<typeof setInterval> };
let timerStarted = false;

function ensureFollowUpTimer() {
  if (timerStarted) return;
  timerStarted = true;
  clearInterval(timers.followUpTimer); // timer lama dari sebelum hot reload
  timers.followUpTimer = setInterval(checkScheduledTasks, 60_000);
}

function checkScheduledTasks() {
  checkFollowUps();
  checkScheduledReport();
}

/** Jalankan laporan harian otomatis saat jam kantor melewati jadwal (default 08:00). */
function checkScheduledReport() {
  const run = currentRun();
  const state = getState();
  if (!state.listing || busyCount("manajer") > 0) return;
  const due = latestReportSlot(now(), state.reportHour);
  const prev = lastReportSlot();
  if (prev === undefined) {
    setLastReportSlot(due);
    return;
  }
  if (due <= prev) return;
  const hasBuyerChat = state.leads.some((l) => l.messages.some((m) => m.from === "buyer"));
  setLastReportSlot(due);
  if (!hasBuyerChat) return;
  void makeReport(run, "jadwal").catch(() => {
    if (isCurrent(run) && lastReportSlot() === due) setLastReportSlot(prev);
  });
}

/** Cari lead yang lama tidak membalas: panas/hangat di-follow-up, lead panas yang menunggu bos diingatkan. */
function checkFollowUps() {
  const run = currentRun();
  const state = getState();
  if (!state.listing) return;
  for (const lead of state.leads) {
    const last = lead.messages.at(-1);
    if (!last || last.from === "buyer" || lead.optedOut || followUpBusy.has(lead.id)) continue;
    const days = Math.floor((now() - last.ts) / DAY_MS);
    if (lead.needsHuman) {
      if (lead.label === "panas" && days >= 1 && !lead.bossReminded) {
        mutate((s) => {
          const l = s.leads.find((x) => x.id === lead.id);
          if (l) l.bossReminded = true;
          s.notifications.push({
            id: `notif-${randomUUID()}`,
            leadId: lead.id,
            text: `${lead.name} menunggu balasan ${state.bossName} sejak ${days} hari`,
          });
        }, run);
        addLog(run, "cs", `Mengingatkan ${state.bossName}: lead prioritas ${lead.name} belum dibalas ${days} hari`);
        void notifySales(run, lead.id, `⏰ Lead prioritas ${lead.name} menunggu balasan sejak ${days} hari`, "hot");
      }
      continue;
    }
    const wait = lead.label && FOLLOW_UP_AFTER_DAYS[lead.label];
    if (!wait || days < wait || (lead.followUps ?? 0) >= MAX_FOLLOW_UPS) continue;
    void followUp(run, lead.id, days);
  }
}

async function followUp(run: number, leadId: string, days: number) {
  const state = getState();
  const lead = findLead(leadId);
  if (!lead || !state.listing) return;
  const nth = (lead.followUps ?? 0) + 1;
  const lastBuyer = lead.messages.findLast((m) => m.from === "buyer");
  const windowOpen = !lead.wa || (lastBuyer !== undefined && now() - lastBuyer.ts < WA_WINDOW_MS);
  const template = followUpTemplate();
  if (!windowOpen && !template) {
    if (!templateWarned.has(leadId)) {
      templateWarned.add(leadId);
      addLog(run, "cs", `Follow-up ${lead.name} tertahan: lewat 24 jam, isi WHATSAPP_FOLLOWUP_TEMPLATE dulu`);
    }
    return;
  }

  followUpBusy.add(leadId);
  try {
    if (windowOpen) {
      const text = await work(run, "cs", `Menulis follow-up ke-${nth} untuk ${lead.name}`, () =>
        runFollowUp(state.listing!, structuredClone(lead), state.bossName, { nth, days, focus: state.brief?.focus }),
      );
      await deliver(run, leadId, "cs", text, true);
    } else {
      const firstName = lead.name.replace(/^(pak|bu|ibu|bapak|mas|mbak|kak)\s+/i, "");
      await work(run, "cs", `Mengirim template follow-up ke ${lead.name}`, () =>
        sendWhatsAppTemplate(lead.wa!, template!, [firstName, state.listing!.title]),
      );
      addMessage(run, leadId, "cs", `[Template WhatsApp "${template!.name}" terkirim]`, true);
    }
    mutate((s) => {
      const l = s.leads.find((x) => x.id === leadId);
      if (l) l.followUps = nth;
    }, run);
    addLog(
      run,
      "cs",
      `Follow-up ke-${nth} ke ${lead.name} (lead ${lead.label ? LEAD_LABEL_TEXT[lead.label].toLowerCase() : "belum dinilai"}, ${days} hari tanpa balasan)`,
    );
  } catch {
    // Kegagalan sudah dicatat di log oleh work().
  } finally {
    followUpBusy.delete(leadId);
    csOnline(run);
  }
}

/** Simulasi waktu berjalan agar follow-up & laporan terjadwal bisa diperlihatkan saat demo. */
export function skipDays(days: number) {
  const run = currentRun();
  const state = getState();
  if (!state.listing) throw new Error("Isi listing dulu.");
  if (lastReportSlot() === undefined) {
    setLastReportSlot(latestReportSlot(now(), state.reportHour));
  }
  advanceClock(days);
  addLog(run, "sistem", `Waktu dimajukan ${days} hari (simulasi)`);
  ensureFollowUpTimer();
  checkScheduledTasks();
}

export function resetOffice() {
  clearReplyQueue();
  resetStore();
}
