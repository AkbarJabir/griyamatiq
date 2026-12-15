import { connection } from "next/server";
import { getState } from "@/lib/office/store";
import { getRenderJob, startRender, type RenderJob } from "@/lib/office/video-render";

const view = (job?: RenderJob) =>
  job && { status: job.status, progress: job.progress, stage: job.stage, error: job.error };

/** Status render MP4 untuk satu video. */
export async function GET(request: Request) {
  await connection();
  const id = new URL(request.url).searchParams.get("id") ?? "";
  return Response.json({ job: view(getRenderJob(id)) ?? null });
}

/** Mulai render MP4 video yang sedang tampil di kantor. */
export async function POST(request: Request) {
  const { id } = (await request.json().catch(() => ({}))) as { id?: string };
  const video = getState().video;
  if (!video || video.id !== id) {
    return Response.json({ ok: false, error: "Video sudah berganti, muat ulang halaman." }, { status: 409 });
  }
  return Response.json({ ok: true, job: view(startRender(video)) });
}
