// Render video promosi menjadi MP4 (dijalankan oleh server kantor sebagai proses terpisah).
// Pakai: node scripts/render-video.mjs <folder-job>
//   <folder-job>/plan.json  rencana video (URL aset relatif, mis. /listing/klip/depan.mp4)
//   <folder-job>/public/    semua aset dengan path yang sama
// Hasil: <folder-job>/video.mp4. Progres dikirim ke stdout sebagai satu JSON per baris.
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, selectComposition } from "@remotion/renderer";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jobDir = path.resolve(process.argv[2] ?? "");
const say = (data) => process.stdout.write(`${JSON.stringify(data)}\n`);

const TYPES = { ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".png": "image/png", ".jpg": "image/jpeg", ".ttf": "font/ttf" };

/** Server aset lokal (bukan server kantor), agar render tidak terhalang login OFFICE_PASSWORD. */
function serveAssets(root) {
  const base = path.resolve(root);
  const server = http.createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    const file = path.resolve(base, "." + pathname);
    const rel = path.relative(base, file);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    const { size } = fs.statSync(file);
    const headers = {
      "Content-Type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream",
      "Access-Control-Allow-Origin": "*",
      "Accept-Ranges": "bytes",
    };
    const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
    if (range) {
      const start = Number(range[1] || 0);
      const end = range[2] ? Number(range[2]) : size - 1;
      res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { ...headers, "Content-Length": size });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

/** Bundle komposisi sekali, dipakai ulang selama kode src/remotion tidak berubah. */
async function getBundle() {
  const srcDir = path.join(appDir, "src", "remotion");
  const hash = createHash("sha1");
  for (const name of fs.readdirSync(srcDir).sort()) {
    const stat = fs.statSync(path.join(srcDir, name));
    hash.update(`${name}:${stat.size}:${stat.mtimeMs}`);
  }
  const outDir = path.join(os.tmpdir(), "ai-office-remotion", hash.digest("hex").slice(0, 12));
  if (fs.existsSync(path.join(outDir, "index.html"))) return outDir;
  say({ stage: "bundle" });
  return bundle({
    entryPoint: path.join(srcDir, "render-entry.tsx"),
    outDir,
    publicDir: null,
    onProgress: () => {},
  });
}

const server = await serveAssets(path.join(jobDir, "public"));
try {
  const base = `http://127.0.0.1:${server.address().port}`;
  const abs = (url) => (url?.startsWith("/") ? base + url : url);
  const raw = JSON.parse(fs.readFileSync(path.join(jobDir, "plan.json"), "utf8").replace(/^\uFEFF/, ""));
  const plan = {
    ...raw,
    assetBase: base,
    music: abs(raw.music),
    map: raw.map && { far: abs(raw.map.far), near: abs(raw.map.near) },
    scenes: raw.scenes.map((s) => ({ ...s, clip: abs(s.clip), vo: s.vo && { ...s.vo, src: abs(s.vo.src) } })),
  };

  const serveUrl = await getBundle();
  say({ stage: "browser" });
  await ensureBrowser();
  const composition = await selectComposition({ serveUrl, id: "PromoVideo", inputProps: plan });
  say({ stage: "render", progress: 0 });
  let last = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    inputProps: plan,
    outputLocation: path.join(jobDir, "video.mp4"),
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 100);
      if (pct !== last) say({ stage: "render", progress: (last = pct) / 100 });
    },
  });
  say({ done: true });
} catch (err) {
  say({ error: err instanceof Error ? err.message : String(err) });
  process.exitCode = 1;
} finally {
  server.close();
}
