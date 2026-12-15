import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { connection } from "next/server";
import { getRenderJob } from "@/lib/office/video-render";

/** Unduh file MP4 hasil render. */
export async function GET(request: Request) {
  await connection();
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const job = getRenderJob(id);
  if (job?.status !== "done" || !job.file) return new Response("Video belum selesai dirender", { status: 404 });
  const { size } = await stat(job.file);
  return new Response(Readable.toWeb(createReadStream(job.file)) as ReadableStream, {
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(size),
      "Content-Disposition": `attachment; filename="video-promosi-v${job.version}.mp4"`,
      "Cache-Control": "no-store",
    },
  });
}
