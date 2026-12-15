"use client";

import { Player } from "@remotion/player";
import { PromoVideo } from "@/remotion/PromoVideo";
import { planDurationInFrames, VIDEO, type VideoPlan } from "@/remotion/types";

export default function VideoPlayer({ plan }: { plan: VideoPlan }) {
  return (
    <Player
      component={PromoVideo}
      inputProps={plan}
      // Pemakaian gratis: perorangan / tim kecil (lihat remotion.dev/license).
      acknowledgeRemotionLicense
      durationInFrames={planDurationInFrames(plan)}
      compositionWidth={VIDEO.width}
      compositionHeight={VIDEO.height}
      fps={VIDEO.fps}
      controls
      loop
      style={{ width: "100%", aspectRatio: `${VIDEO.width} / ${VIDEO.height}`, borderRadius: 12, overflow: "hidden" }}
    />
  );
}
