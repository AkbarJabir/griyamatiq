import "server-only";
import { execFile } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { appendFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ImageResponse } from "next/og";
import { CLIP_CHUNK_BYTES, type VideoClip } from "./types";

/**
 * Klip video mentah unggahan agen properti. File dikirim per potongan (lihat ListingForm) karena proxy Next.js
 * hanya menampung body ≤ 10 MB. Setelah lengkap, klip dikonversi ke 720×1280 H.264 tanpa suara (HP sering merekam
 * HEVC/4K yang berat atau tak bisa diputar browser), lalu dibuat strip 3 cuplikan untuk "dilihat" AI.
 * Semua disimpan di disk: <id>.mp4, <id>.json, <id>-strip.png.
 */

export const UPLOAD_DIR = path.join(os.tmpdir(), "ai-office-uploads");
export const CHUNK_BYTES = CLIP_CHUNK_BYTES;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type UploadedClip = { id: string; name: string; seconds: number };

const file = (id: string, suffix: string) => {
  if (!ID.test(id)) throw new Error("ID klip tidak valid.");
  return path.join(UPLOAD_DIR, `${id}${suffix}`);
};
export const clipFile = (id: string) => file(id, ".mp4");
export const stripFile = (id: string) => file(id, "-strip.png");

/** ffmpeg/ffprobe bawaan Remotion (tidak perlu instalasi terpisah); cadangan: yang ada di PATH. */
function tool(name: "ffmpeg" | "ffprobe") {
  const root = path.join(process.cwd(), "node_modules", "@remotion");
  const dir = existsSync(root) ? readdirSync(root).find((d) => d.startsWith("compositor-")) : undefined;
  const exe = dir && path.join(root, dir, process.platform === "win32" ? `${name}.exe` : name);
  return exe && existsSync(exe) ? { cmd: exe, cwd: path.dirname(exe) } : { cmd: name, cwd: undefined };
}

function run(name: "ffmpeg" | "ffprobe", args: string[], binary = false): Promise<Buffer> {
  const { cmd, cwd } = tool(name);
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      {
        cwd,
        encoding: "buffer",
        maxBuffer: 64 * 1024 * 1024,
        env: { ...process.env, LD_LIBRARY_PATH: [cwd, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":") },
      },
      (err, stdout, stderr) => {
        if (err) reject(new Error(stderr.toString().trim().split("\n").pop() || err.message));
        else resolve(binary ? stdout : Buffer.from(stdout.toString().trim()));
      },
    );
  });
}

/** Tambahkan satu potongan file. `offset` harus sama dengan ukuran yang sudah diterima. */
export async function appendChunk(id: string, offset: number, data: Uint8Array): Promise<number> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const raw = file(id, ".raw");
  const size = offset === 0 ? 0 : await stat(raw).then((s) => s.size, () => -1);
  if (size !== offset) throw new Error(`Potongan tidak berurutan (diterima ${size}, dikirim ${offset}).`);
  if (offset === 0) await writeFile(raw, data);
  else await appendFile(raw, data);
  return offset + data.byteLength;
}

async function frameJpeg(src: string, at: number): Promise<string> {
  const jpg = await run(
    "ffmpeg",
    ["-v", "error", "-ss", at.toFixed(2), "-i", src, "-frames:v", "1", "-vf", "scale=240:427", "-q:v", "4", "-f", "image2pipe", "-c:v", "mjpeg", "pipe:1"],
    true,
  );
  return `data:image/jpeg;base64,${jpg.toString("base64")}`;
}

async function makeStrip(src: string, seconds: number): Promise<Buffer> {
  const frames = await Promise.all([0.15, 0.5, 0.85].map((p) => frameJpeg(src, seconds * p)));
  const image = new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%" }}>
        {frames.map((f, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={f} alt="" width={240} height={427} />
        ))}
      </div>
    ),
    { width: 720, height: 427 },
  );
  return Buffer.from(await image.arrayBuffer());
}

/** Konversi file lengkap → klip siap pakai. Bisa lama untuk video panjang/4K. */
export async function finishUpload(id: string, name: string): Promise<UploadedClip> {
  const raw = file(id, ".raw");
  const out = clipFile(id);
  try {
    // ffmpeg bawaan Remotion tidak punya filter `fps`, jadi frame rate diatur lewat -r.
    await run("ffmpeg", [
      "-v", "error", "-y", "-i", raw,
      "-vf", "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280", "-r", "30",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
      "-an", "-movflags", "+faststart", out,
    ]);
  } catch {
    await rm(out, { force: true });
    throw new Error("File ini bukan video yang bisa dibaca. Coba ekspor ulang dari HP sebagai MP4/MOV.");
  } finally {
    await rm(raw, { force: true });
  }
  const seconds = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out])).toString());
  if (!(seconds > 0.5)) throw new Error("Video terlalu pendek (minimal 1 detik).");
  await writeFile(stripFile(id), await makeStrip(out, seconds));
  const clip: UploadedClip = { id, name: name.slice(0, 120), seconds: Math.round(seconds * 100) / 100 };
  await writeFile(file(id, ".json"), JSON.stringify(clip));
  return clip;
}

export async function getUpload(id: string): Promise<UploadedClip | undefined> {
  try {
    return JSON.parse(await readFile(file(id, ".json"), "utf8")) as UploadedClip;
  } catch {
    return undefined;
  }
}

export const toVideoClip = (c: UploadedClip): VideoClip => ({
  src: `/api/office/clip/${c.id}`,
  seconds: c.seconds,
  strip: `/api/office/clip/${c.id}/strip`,
});
