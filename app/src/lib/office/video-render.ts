import "server-only";
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile, copyFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { VideoPlan } from "@/remotion/types";
import { renderMap } from "./map-image";
import { audio } from "./store";
import type { PromoVideoState } from "./types";
import { clipFile } from "./uploads";

/**
 * Render video promosi menjadi MP4 lewat scripts/render-video.mjs (proses terpisah, agar server kantor tetap ringan).
 * Semua aset disalin dulu ke folder job; perender tidak mengambil apa pun dari server kantor.
 */

export type RenderJob = {
  status: "rendering" | "done" | "error";
  /** 0–1 */
  progress: number;
  stage: "menyiapkan" | "bundle" | "browser" | "render" | "selesai";
  file?: string;
  error?: string;
  version: number;
};

const g = globalThis as unknown as { renderJobs?: Map<string, RenderJob> };
const jobs = (g.renderJobs ??= new Map());

export const getRenderJob = (videoId: string) => jobs.get(videoId);

const publicDir = () => path.join(process.cwd(), "public");

/** Salin/tulis satu aset ke folder job. Mengembalikan URL relatif baru untuk rencana video. */
async function stageAsset(url: string | undefined, root: string): Promise<string | undefined> {
  if (!url) return url;
  const target = (rel: string) => path.join(root, ...rel.split("/"));
  const write = async (rel: string, data: Buffer | Uint8Array) => {
    await mkdir(path.dirname(target(rel)), { recursive: true });
    await writeFile(target(rel), data);
    return `/${rel}`;
  };

  const vo = url.match(/^\/api\/office\/audio\/([\w-]+)$/);
  if (vo) {
    const wav = audio().get(vo[1]);
    return wav ? write(`audio/${vo[1]}.wav`, wav) : undefined;
  }
  if (url.startsWith("/api/office/map?")) {
    const q = new URL(url, "http://x").searchParams;
    const z = Number(q.get("z"));
    const safeZoom = Number.isFinite(z) ? Math.trunc(z) : 15;
    const png = await renderMap({ lat: Number(q.get("lat")), lon: Number(q.get("lon")) }, safeZoom);
    return write(`map/${safeZoom}.png`, new Uint8Array(png));
  }
  const clip = url.match(/^\/api\/office\/clip\/([\w-]+)$/);
  if (clip) {
    const rel = `clip/${clip[1]}.mp4`;
    await mkdir(path.dirname(target(rel)), { recursive: true });
    await copyFile(clipFile(clip[1]), target(rel));
    return `/${rel}`;
  }
  // Aset statis dari folder public (klip, musik).
  const base = path.resolve(publicDir());
  const rawRel = url.replace(/^\//, "").split("?")[0];
  const source = path.resolve(base, ...rawRel.split("/"));
  const rel = path.relative(base, source).split(path.sep).join("/");
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return undefined;
  await mkdir(path.dirname(target(rel)), { recursive: true });
  await copyFile(source, target(rel));
  return `/${rel}`;
}

async function stagePlan(plan: VideoPlan, root: string): Promise<VideoPlan> {
  for (const weight of [400, 700, 800]) await stageAsset(`/fonts/PlusJakartaSans-${weight}.ttf`, root);
  const scenes = [];
  for (const scene of plan.scenes) {
    const clip = "clip" in scene ? await stageAsset(scene.clip, root) : undefined;
    const voSrc = await stageAsset(scene.vo?.src, root);
    scenes.push({
      ...scene,
      ...("clip" in scene ? { clip } : {}),
      vo: scene.vo && { ...scene.vo, src: voSrc, seconds: voSrc ? scene.vo.seconds : undefined },
    } as VideoPlan["scenes"][number]);
  }
  const map = plan.map && {
    far: (await stageAsset(plan.map.far, root)) ?? "",
    near: (await stageAsset(plan.map.near, root)) ?? "",
  };
  return {
    ...plan,
    music: await stageAsset(plan.music, root),
    map: map?.far && map.near ? map : undefined,
    scenes,
  };
}

/** Mulai render (atau kembalikan job yang sudah ada untuk video ini). */
export function startRender(video: PromoVideoState): RenderJob {
  const existing = jobs.get(video.id);
  if (existing && existing.status !== "error") return existing;

  const job: RenderJob = { status: "rendering", progress: 0, stage: "menyiapkan", version: video.version };
  jobs.set(video.id, job);
  const dir = path.join(os.tmpdir(), "ai-office-render", video.id);

  void (async () => {
    try {
      await rm(dir, { recursive: true, force: true });
      const plan = await stagePlan(video.plan, path.join(dir, "public"));
      await writeFile(path.join(dir, "plan.json"), JSON.stringify(plan));
      await runScript(dir, job);
      const file = path.join(dir, "video.mp4");
      await stat(file);
      Object.assign(job, { status: "done", progress: 1, stage: "selesai", file });
    } catch (err) {
      Object.assign(job, { status: "error", error: err instanceof Error ? err.message : String(err) });
    }
  })();
  return job;
}

function runScript(dir: string, job: RenderJob): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(process.cwd(), "scripts", "render-video.mjs"), dir], {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let buffer = "";
    let error = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        try {
          const msg = JSON.parse(line) as { stage?: RenderJob["stage"]; progress?: number; error?: string };
          if (msg.stage) job.stage = msg.stage;
          if (typeof msg.progress === "number") job.progress = msg.progress;
          if (msg.error) error = msg.error;
        } catch {
          // Baris log biasa dari Remotion, abaikan.
        }
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-2000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0 && !error) resolve();
      else reject(new Error(error || stderr.trim().split("\n").pop() || `Render gagal (kode ${code})`));
    });
  });
}
