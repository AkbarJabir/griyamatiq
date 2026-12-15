import { TransitionSeries, linearTiming, type TransitionPresentation } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { Building2, CheckCircle2, Home, MapPin, MessageCircle } from "lucide-react";
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  Easing,
  Html5Audio,
  Img,
  interpolate,
  OffthreadVideo,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  sceneFrames,
  TRANSITION_FRAMES,
  VIDEO,
  VO_DELAY_SECONDS,
  voiceWindows,
  type VideoPlan,
  type VideoScene,
  type VideoLook,
} from "./types";
import { buildCaptions } from "./subtitles";

const FONT = "'Plus Jakarta Sans', 'Segoe UI', sans-serif";
// Warna dari plan.look (berbeda per listing), dipasang sebagai CSS variable di akar komposisi.
const TEAL = "var(--v-main)";
const TEAL_LIGHT = "var(--v-light)";
const NAVY = "var(--v-dark)";
const GOLD = "var(--v-accent)";
const WA_GREEN = "#25d366";
const DEFAULT_LOOK: VideoLook = { main: "#0f766e", dark: "#0f172a", light: "#5eead4", accent: "#fbbf24", motion: "geser" };

// Font yang sama dengan brosur, dimuat sekali per lokasi aset (pratinjau: server kantor; render MP4: server aset).
const fontJobs = new Map<string, Promise<void>>();

function loadFonts(base: string): Promise<void> {
  let job = fontJobs.get(base);
  if (!job) {
    job = Promise.all(
      [400, 700, 800].map(async (weight) => {
        const font = new FontFace("Plus Jakarta Sans", `url(${base}/fonts/PlusJakartaSans-${weight}.ttf)`, {
          weight: String(weight),
        });
        document.fonts.add(await font.load());
      }),
    )
      .then(() => undefined)
      .catch(() => undefined);
    fontJobs.set(base, job);
  }
  return job;
}

/** Menahan frame sampai font siap, agar teks tidak berganti font di tengah video. */
function FontGate({ base }: { base: string }) {
  const [handle] = useState(() => delayRender("Memuat font video"));
  useEffect(() => {
    void loadFonts(base).finally(() => continueRender(handle));
  }, [base, handle]);
  return null;
}

// ---------- Bantuan animasi ----------

/** 0 → 1 dengan pegas, mulai pada frame `delay`. `bouncy` = sedikit memantul. */
function useEnter(delay = 0, bouncy = false) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: bouncy ? { damping: 11, mass: 0.7 } : { damping: 200 } });
}

const rupiahNumber = (max: number) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: max });

/** 850000000 → { value: 850, unit: "Juta" }, 1250000000 → { value: 1.25, unit: "Miliar" } */
function priceParts(rupiah: number) {
  return rupiah >= 1_000_000_000
    ? { value: rupiah / 1_000_000_000, unit: "Miliar", digits: 2 }
    : { value: rupiah / 1_000_000, unit: "Juta", digits: 0 };
}

function shortRupiah(rupiah: number) {
  const { value, unit, digits } = priceParts(rupiah);
  return `Rp ${rupiahNumber(Math.max(digits, 1)).format(value)} ${unit}`;
}

/** Klip dengan efek "Ken Burns" (zoom pelan) agar gambar terasa hidup. */
function Clip({ src, frames, zoomOut = false, rate }: { src: string; frames: number; zoomOut?: boolean; rate?: number }) {
  const frame = useCurrentFrame();
  const [from, to] = zoomOut ? [1.16, 1.04] : [1.04, 1.16];
  const scale = interpolate(frame, [0, frames], [from, to], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})` }}>
      <OffthreadVideo src={src} muted playbackRate={rate ?? 1} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </AbsoluteFill>
  );
}

function Shade({ style }: { style: CSSProperties }) {
  return <AbsoluteFill style={style} />;
}

/** Kalimat yang muncul kata per kata dari bawah. */
function WordsUp({ text, delay, style }: { text: string; delay: number; style: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: "0.28em", ...style }}>
      {text.split(/\s+/).map((word, i) => {
        const p = spring({ frame: frame - delay - i * 3, fps, config: { damping: 200 } });
        return (
          <span key={i} style={{ display: "inline-block", opacity: p, transform: `translateY(${(1 - p) * 60}px)` }}>
            {word}
          </span>
        );
      })}
    </div>
  );
}

function Pill({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 14,
        padding: "16px 30px",
        borderRadius: 999,
        fontWeight: 700,
        fontSize: 40,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

// ---------- Adegan ----------

type SceneOf<K extends VideoScene["kind"]> = Extract<VideoScene, { kind: K }>;

function Opening({ scene, plan, frames }: { scene: SceneOf<"pembuka">; plan: VideoPlan; frames: number }) {
  const badge = useEnter(6, true);
  const chip = useEnter(12);
  const bar = useEnter(18);
  return (
    <AbsoluteFill>
      <Clip src={scene.clip} frames={frames} rate={scene.playbackRate} />
      <Shade
        style={{
          background:
            "linear-gradient(to bottom, rgba(15,23,42,0.55) 0%, rgba(15,23,42,0) 26%, rgba(15,23,42,0) 48%, rgba(15,23,42,0.9) 100%)",
        }}
      />
      <div style={{ position: "absolute", top: 230, left: 72, display: "flex", flexDirection: "column", gap: 22, alignItems: "flex-start" }}>
        <Pill style={{ background: GOLD, color: NAVY, fontWeight: 800, letterSpacing: 4, transform: `scale(${badge})` }}>
          DIJUAL
        </Pill>
        <Pill
          style={{
            background: "rgba(255,255,255,0.92)",
            color: NAVY,
            opacity: chip,
            transform: `translateX(${(1 - chip) * -80}px)`,
          }}
        >
          <MapPin size={40} color="currentColor" style={{ color: TEAL }} strokeWidth={2.6} />
          {plan.location}
        </Pill>
      </div>
      <div style={{ position: "absolute", left: 72, right: 72, bottom: 900 }}>
        <WordsUp
          text={scene.headline}
          delay={10}
          style={{ color: "white", fontWeight: 800, fontSize: 100, lineHeight: 1.08, textShadow: "0 6px 30px rgba(0,0,0,0.45)" }}
        />
        <div style={{ marginTop: 34, height: 12, width: 260 * bar, borderRadius: 6, background: TEAL_LIGHT }} />
      </div>
    </AbsoluteFill>
  );
}

function Price({ scene, plan, frames }: { scene: SceneOf<"harga">; plan: VideoPlan; frames: number }) {
  const frame = useCurrentFrame();
  const label = useEnter(0);
  const count = interpolate(frame, [4, 30], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const installment = useEnter(26, true);
  const focus = useEnter(36, true);
  const { value, unit, digits } = priceParts(plan.price ?? 0);
  const shown = count < 1 ? Math.round(value * count * 10 ** digits) / 10 ** digits : value;
  // Fokus dari Manajer yang sudah membahas cicilan menggantikan label cicilan, agar tidak tampil dua kali.
  const showInstallment = Boolean(plan.installment) && !/cicilan/i.test(plan.focus ?? "");

  return (
    <AbsoluteFill>
      {scene.clip ? (
        <>
          <Clip src={scene.clip} frames={frames} zoomOut rate={scene.playbackRate} />
          <Shade style={{ background: "rgba(15,23,42,0.68)" }} />
        </>
      ) : (
        <Shade style={{ background: `linear-gradient(${150 + frame * 0.6}deg, ${TEAL} 0%, color-mix(in srgb, ${TEAL} 55%, ${NAVY}) 55%, ${NAVY} 100%)` }} />
      )}
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          textAlign: "center",
          // Isi dipusatkan di atas pita subtitle.
          padding: "160px 72px 760px",
          color: "white",
        }}
      >
        <div style={{ fontSize: 46, fontWeight: 700, letterSpacing: 10, color: TEAL_LIGHT, opacity: label }}>HARGA</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 22, marginTop: 10 }}>
          <span style={{ fontSize: 84, fontWeight: 700 }}>Rp</span>
          <span style={{ fontSize: 230, fontWeight: 800, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
            {rupiahNumber(digits).format(shown)}
          </span>
          <span style={{ fontSize: 84, fontWeight: 700 }}>{unit}</span>
        </div>
        {showInstallment && plan.installment && (
          <Pill
            style={{
              marginTop: 44,
              background: "white",
              color: TEAL,
              fontSize: 48,
              transform: `scale(${installment})`,
              opacity: installment,
            }}
          >
            Cicilan ± {shortRupiah(plan.installment)}/bulan*
          </Pill>
        )}
        {plan.focus && (
          <div
            style={{
              marginTop: 44,
              padding: "22px 40px",
              borderRadius: 24,
              background: GOLD,
              color: NAVY,
              fontSize: 54,
              fontWeight: 800,
              transform: `rotate(-2deg) scale(${focus})`,
              boxShadow: "0 18px 50px rgba(0,0,0,0.35)",
            }}
          >
            {plan.focus}
            {plan.installment && !showInstallment && "*"}
          </div>
        )}
        {plan.installment && (
          <div style={{ marginTop: 34, fontSize: 30, opacity: Math.max(installment, focus) * 0.75 }}>*Estimasi, tergantung bank</div>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function Tour({ scene, frames, index }: { scene: SceneOf<"tur">; frames: number; index: number }) {
  const card = useEnter(6);
  return (
    <AbsoluteFill>
      <Clip src={scene.clip} frames={frames} zoomOut={index % 2 === 1} rate={scene.playbackRate} />
      <Shade style={{ background: "linear-gradient(to bottom, rgba(15,23,42,0.45) 0%, rgba(15,23,42,0) 25%)" }} />
      <div
        style={{
          position: "absolute",
          left: 72,
          top: 230,
          maxWidth: 936,
          display: "flex",
          alignItems: "stretch",
          borderRadius: 28,
          overflow: "hidden",
          background: "white",
          boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
          opacity: card,
          transform: `translateX(${(1 - card) * -900}px)`,
        }}
      >
        <div style={{ width: 16, background: TEAL }} />
        <div style={{ padding: "28px 40px", fontSize: 68, fontWeight: 800, color: NAVY }}>{scene.label}</div>
      </div>
    </AbsoluteFill>
  );
}

/** Pin rumah yang jatuh lalu memantul, dengan gelombang berdenyut. */
function Pin({ delay }: { delay: number }) {
  const frame = useCurrentFrame();
  const drop = useEnter(delay, true);
  const pulse = (Math.max(0, frame - delay - 10) % 36) / 36;
  return (
    <div style={{ position: "absolute", left: 540, top: 960, width: 0, height: 0 }}>
      {frame > delay + 10 && (
        <div
          style={{
            position: "absolute",
            left: -70,
            top: -70,
            width: 140,
            height: 140,
            borderRadius: "50%",
            border: `8px solid ${TEAL}`,
            transform: `scale(${1 + pulse * 2})`,
            opacity: 0.7 * (1 - pulse),
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          left: -75,
          top: -190,
          width: 150,
          height: 190,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          opacity: Math.min(1, drop * 2),
          transform: `translateY(${(1 - drop) * -400}px)`,
        }}
      >
        <div
          style={{
            width: 150,
            height: 150,
            borderRadius: "50%",
            background: TEAL,
            border: "10px solid white",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 16px 40px rgba(0,0,0,0.35)",
          }}
        >
          <Home size={70} color="white" strokeWidth={2.6} />
        </div>
        <div
          style={{
            width: 0,
            height: 0,
            marginTop: -6,
            borderLeft: "26px solid transparent",
            borderRight: "26px solid transparent",
            borderTop: "40px solid white",
          }}
        />
      </div>
    </div>
  );
}

function NearbyItem({ text, delay }: { text: string; delay: number }) {
  const p = useEnter(delay);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 18,
        padding: "16px 28px",
        borderRadius: 22,
        background: "rgba(255,255,255,0.96)",
        color: NAVY,
        fontSize: 40,
        fontWeight: 700,
        boxShadow: "0 12px 34px rgba(15,23,42,0.22)",
        opacity: p,
        transform: `translateX(${(1 - p) * 300}px)`,
      }}
    >
      <CheckCircle2 size={42} color="currentColor" style={{ color: TEAL }} strokeWidth={2.6} />
      {text}
    </div>
  );
}

function Location({ plan, frames }: { plan: VideoPlan; frames: number }) {
  const frame = useCurrentFrame();
  const head = useEnter(4);
  const pinAt = Math.round(frames * 0.42);
  const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) } as const;
  const swap = [frames * 0.3, frames * 0.45];

  return (
    <AbsoluteFill style={{ backgroundColor: "#dbeafe" }}>
      {plan.map ? (
        <>
          {/* Zoom dari peta kota (jauh) ke peta lingkungan (dekat) */}
          <AbsoluteFill
            style={{
              opacity: interpolate(frame, swap, [1, 0], ease),
              transform: `scale(${interpolate(frame, [0, swap[1]], [1, 2.4], ease)})`,
            }}
          >
            <Img src={plan.map.far} style={{ width: "100%", height: "100%" }} />
          </AbsoluteFill>
          <AbsoluteFill
            style={{
              opacity: interpolate(frame, swap, [0, 1], ease),
              transform: `scale(${interpolate(frame, [swap[0], frames], [1.5, 1], ease)})`,
            }}
          >
            <Img src={plan.map.near} style={{ width: "100%", height: "100%" }} />
          </AbsoluteFill>
          <Shade style={{ background: "rgba(15,23,42,0.12)" }} />
        </>
      ) : (
        // Cadangan tanpa peta: infografis dengan pola kisi.
        <Shade
          style={{
            background: `repeating-linear-gradient(0deg, rgba(255,255,255,0.07) 0 2px, transparent 2px 120px),
              repeating-linear-gradient(90deg, rgba(255,255,255,0.07) 0 2px, transparent 2px 120px),
              linear-gradient(160deg, ${TEAL}, ${NAVY})`,
          }}
        />
      )}

      <Pin delay={pinAt} />

      <div
        style={{
          position: "absolute",
          top: 230,
          left: 72,
          right: 72,
          padding: "30px 40px",
          borderRadius: 32,
          background: "white",
          boxShadow: "0 20px 60px rgba(15,23,42,0.25)",
          opacity: head,
          transform: `translateY(${(1 - head) * -60}px)`,
        }}
      >
        <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 8, color: TEAL }}>LOKASI</div>
        <div style={{ fontSize: 76, fontWeight: 800, color: NAVY, lineHeight: 1.1 }}>{plan.location}</div>
      </div>

      <div style={{ position: "absolute", left: 72, right: 72, top: 460, display: "flex", flexDirection: "column", gap: 12 }}>
        {plan.nearby.map((place, i) => (
          <NearbyItem key={place} text={place} delay={pinAt + 8 + i * 6} />
        ))}
      </div>

      {plan.map && (
        <div
          style={{
            position: "absolute",
            right: 16,
            bottom: 12,
            padding: "4px 10px",
            borderRadius: 8,
            fontSize: 22,
            color: NAVY,
            background: "rgba(255,255,255,0.8)",
          }}
        >
          © OpenStreetMap contributors
        </div>
      )}
    </AbsoluteFill>
  );
}

function CallToAction({ plan }: { plan: VideoPlan }) {
  const frame = useCurrentFrame();
  const logo = useEnter(2, true);
  const button = useEnter(16, true);
  const name = useEnter(24);
  const beat = frame > 30 ? 1 + 0.04 * Math.sin((frame - 30) / 4) : 1;

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${50 + 20 * Math.sin(frame / 25)}% 30%, color-mix(in srgb, ${TEAL} 70%, white) 0%, ${TEAL} 35%, ${NAVY} 100%)`,
        justifyContent: "center",
        alignItems: "center",
        textAlign: "center",
        padding: "80px 80px 760px",
        color: "white",
      }}
    >
      <div
        style={{
          width: 170,
          height: 170,
          borderRadius: 48,
          background: "rgba(255,255,255,0.15)",
          border: "3px solid rgba(255,255,255,0.35)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transform: `scale(${logo})`,
        }}
      >
        <Building2 size={90} color="white" strokeWidth={2.2} />
      </div>
      <WordsUp
        text={plan.cta}
        delay={6}
        style={{ justifyContent: "center", marginTop: 56, fontSize: 96, fontWeight: 800, lineHeight: 1.1 }}
      />
      <div
        style={{
          marginTop: 64,
          display: "flex",
          alignItems: "center",
          gap: 22,
          padding: "30px 54px",
          borderRadius: 999,
          background: WA_GREEN,
          color: "white",
          fontSize: 64,
          fontWeight: 800,
          boxShadow: "0 20px 60px rgba(37,211,102,0.45)",
          transform: `scale(${button * beat})`,
        }}
      >
        <MessageCircle size={70} color="white" strokeWidth={2.6} />
        {plan.agency.whatsapp}
      </div>
      <div style={{ marginTop: 40, fontSize: 48, fontWeight: 700, opacity: name, color: TEAL_LIGHT }}>{plan.agency.name}</div>
    </AbsoluteFill>
  );
}

function Scene({ scene, plan, index }: { scene: VideoScene; plan: VideoPlan; index: number }) {
  return (
    <>
      <SceneVisual scene={scene} plan={plan} index={index} />
      {scene.vo?.text && <Subtitles scene={scene} />}
      {scene.vo?.src && (
        <Sequence from={Math.round(VO_DELAY_SECONDS * VIDEO.fps)} layout="none">
          <Html5Audio src={scene.vo.src} />
        </Sequence>
      )}
    </>
  );
}

/** Pita subtitle: tepat di atas 35% bawah layar yang tertutup tombol Reels/TikTok. */
const SUBTITLE_BOTTOM = 700;

function Subtitles({ scene }: { scene: VideoScene }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vo = scene.vo!;
  // Tanpa rekaman (TTS gagal), perkirakan 2,5 kata/detik agar subtitle tetap tampil.
  const seconds =
    vo.seconds ?? Math.min(scene.seconds - VO_DELAY_SECONDS - 0.3, vo.text.split(/\s+/).length / 2.5);
  const captions = buildCaptions(vo.text, seconds);
  const t = frame / fps - VO_DELAY_SECONDS;
  const index = captions.findIndex((c, i) => t >= c.from && (t < c.to || (i === captions.length - 1 && t < c.to + 0.4)));
  if (index < 0) return null;
  const caption = captions[index];
  const pop = spring({ frame: frame - Math.round((caption.from + VO_DELAY_SECONDS) * fps), fps, config: { damping: 18, mass: 0.5 } });

  return (
    <div
      style={{
        position: "absolute",
        left: 60,
        right: 60,
        bottom: SUBTITLE_BOTTOM,
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          maxWidth: 900,
          padding: "14px 28px",
          borderRadius: 22,
          background: "rgba(15,23,42,0.72)",
          color: "white",
          fontSize: 60,
          fontWeight: 800,
          lineHeight: 1.18,
          textAlign: "center",
          transform: `scale(${0.88 + 0.12 * pop})`,
          opacity: Math.min(1, pop * 1.5),
        }}
      >
        {caption.text.split(" ").map((word, i) => (
          <span key={i} style={{ color: /\d/.test(word) ? GOLD : undefined }}>
            {i > 0 && " "}
            {word}
          </span>
        ))}
      </div>
    </div>
  );
}

function SceneVisual({ scene, plan, index }: { scene: VideoScene; plan: VideoPlan; index: number }) {
  const frames = sceneFrames(scene);
  switch (scene.kind) {
    case "pembuka":
      return <Opening scene={scene} plan={plan} frames={frames} />;
    case "harga":
      return <Price scene={scene} plan={plan} frames={frames} />;
    case "tur":
      return <Tour scene={scene} frames={frames} index={index} />;
    case "lokasi":
      return <Location plan={plan} frames={frames} />;
    case "ajakan":
      return <CallToAction plan={plan} />;
  }
}

/**
 * Transisi menuju adegan berikutnya. Polanya (`motion`) berbeda per listing agar video tiap rumah tidak terasa sama.
 * Dipanggil sebagai fungsi (bukan <Komponen />) karena TransitionSeries hanya menerima anak langsung.
 */
function transitionTo(next: VideoScene["kind"], key: string, motion: VideoLook["motion"]) {
  const timing = linearTiming({ durationInFrames: TRANSITION_FRAMES });
  const t = <T extends Record<string, unknown>>(presentation: TransitionPresentation<T>) => (
    <TransitionSeries.Transition key={key} timing={timing} presentation={presentation} />
  );
  const presentations = {
    geser: {
      harga: t(slide({ direction: "from-bottom" })),
      tur: t(slide({ direction: "from-right" })),
      lokasi: t(wipe({ direction: "from-left" })),
      lain: t(fade()),
    },
    sapu: {
      harga: t(wipe({ direction: "from-top-left" })),
      tur: t(wipe({ direction: "from-bottom" })),
      lokasi: t(slide({ direction: "from-top" })),
      lain: t(wipe({ direction: "from-right" })),
    },
    pudar: {
      harga: t(fade()),
      tur: t(slide({ direction: "from-left" })),
      lokasi: t(fade()),
      lain: t(slide({ direction: "from-bottom" })),
    },
  }[motion];
  return next === "harga" || next === "tur" || next === "lokasi" ? presentations[next] : presentations.lain;
}

const MUSIC_VOLUME = 0.32;
/** Volume musik selama narator bicara (± -12 dB dari normal), rata tanpa naik-turun di jeda pendek. */
const MUSIC_UNDER_VOICE = 0.08;
/** Jeda VO yang lebih pendek dari ini dianggap satu rentang, agar musik tidak "memompa". */
const MERGE_GAP_FRAMES = 45;
const RAMP_FRAMES = 15;

/** Gabungkan rentang VO yang jedanya pendek, sehingga musik tetap rata selama narasi. */
function mergeWindows(windows: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [from, to] of windows) {
    const last = out.at(-1);
    if (last && from - last[1] < MERGE_GAP_FRAMES) last[1] = to;
    else out.push([from, to]);
  }
  return out;
}

/** Backsound berulang: lebih keras di awal & akhir, rata dan pelan selama narasi, memudar di akhir video. */
function BackgroundMusic({ plan }: { plan: VideoPlan }) {
  const { durationInFrames } = useVideoConfig();
  if (!plan.music) return null;
  const windows = mergeWindows(voiceWindows(plan));
  const volume = (frame: number) => {
    // 0 = tidak ada narasi, 1 = sedang narasi (dengan transisi halus RAMP_FRAMES).
    const duck = Math.max(
      0,
      ...windows.map(([from, to]) =>
        interpolate(frame, [from - RAMP_FRAMES, from, to, to + RAMP_FRAMES], [0, 1, 1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
      ),
    );
    const fade = interpolate(frame, [0, 15, durationInFrames - 45, durationInFrames], [0, 1, 1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    return (MUSIC_VOLUME + (MUSIC_UNDER_VOICE - MUSIC_VOLUME) * duck) * fade;
  };
  return <Html5Audio src={plan.music} loop loopVolumeCurveBehavior="extend" volume={volume} />;
}

function ProgressBar() {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 10, background: "rgba(255,255,255,0.25)" }}>
      <div style={{ height: "100%", width: `${(frame / Math.max(1, durationInFrames - 1)) * 100}%`, background: TEAL_LIGHT }} />
    </div>
  );
}

/** Komposisi Remotion: dipakai Player (pratinjau di browser) dan renderer (file MP4). */
export function PromoVideo(plan: VideoPlan) {
  const tourIndex = plan.scenes.map((_, i) => plan.scenes.slice(0, i).filter((s) => s.kind === "tur").length);
  const look = plan.look ?? DEFAULT_LOOK;
  const vars = {
    "--v-main": look.main,
    "--v-dark": look.dark,
    "--v-light": look.light,
    "--v-accent": look.accent,
  } as CSSProperties;
  return (
    <AbsoluteFill style={{ ...vars, backgroundColor: NAVY, fontFamily: FONT }}>
      <FontGate base={plan.assetBase ?? ""} />
      <TransitionSeries>
        {plan.scenes.map((scene, i) => (
          <Fragment key={i}>
            {i > 0 && transitionTo(scene.kind, `t${i}`, look.motion)}
            <TransitionSeries.Sequence durationInFrames={sceneFrames(scene)}>
              <Scene scene={scene} plan={plan} index={tourIndex[i]} />
            </TransitionSeries.Sequence>
          </Fragment>
        ))}
      </TransitionSeries>
      <ProgressBar />
      <BackgroundMusic plan={plan} />
    </AbsoluteFill>
  );
}

