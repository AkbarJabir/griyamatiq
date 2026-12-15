// Titik masuk Remotion untuk render MP4 (dipakai scripts/render-video.mjs, bukan oleh Next.js).
import { Composition, registerRoot } from "remotion";
import { PromoVideo } from "./PromoVideo";
import { planDurationInFrames, VIDEO, type VideoPlan } from "./types";

const EMPTY: VideoPlan = {
  price: 0,
  location: "",
  nearby: [],
  cta: "",
  agency: { name: "", whatsapp: "" },
  scenes: [{ kind: "ajakan", seconds: 1 }],
};

function Root() {
  return (
    <Composition
      id="PromoVideo"
      component={PromoVideo}
      width={VIDEO.width}
      height={VIDEO.height}
      fps={VIDEO.fps}
      durationInFrames={planDurationInFrames(EMPTY)}
      defaultProps={EMPTY}
      calculateMetadata={({ props }) => ({ durationInFrames: planDurationInFrames(props) })}
    />
  );
}

registerRoot(Root);
