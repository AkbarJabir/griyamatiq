"use client";

import dynamic from "next/dynamic";
import type { VideoPlan } from "@/remotion/types";

// Player Remotion membaca waktu saat dirender, jadi hanya dijalankan di browser (bukan prerender server).
const VideoPlayer = dynamic(() => import("./VideoPlayer"), {
  ssr: false,
  loading: () => <div className="aspect-[9/16] w-full animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />,
});

/** Pratinjau video langsung di browser, tanpa menunggu file MP4 dibuat. */
export function VideoPreview({ plan }: { plan: VideoPlan }) {
  return <VideoPlayer plan={plan} />;
}
