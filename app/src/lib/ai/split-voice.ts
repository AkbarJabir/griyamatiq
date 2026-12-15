/**
 * Memotong satu rekaman VO (PCM 16-bit mono) menjadi beberapa baris naskah.
 * Batas tiap baris diperkirakan dari panjang teksnya, lalu digeser ke jeda (hening) terdekat;
 * jeda panjang diutamakan karena akhir kalimat biasanya lebih panjang daripada jeda koma.
 */

const FRAME_SECONDS = 0.01;
const SILENCE_RMS = 450;
const MIN_GAP_SECONDS = 0.08;

type Gap = { start: number; end: number };

function frameLoudness(pcm: Buffer, sampleRate: number): number[] {
  const size = Math.round(sampleRate * FRAME_SECONDS);
  const out: number[] = [];
  for (let i = 0; i + size * 2 <= pcm.length; i += size * 2) {
    let sum = 0;
    for (let j = 0; j < size; j++) {
      const v = pcm.readInt16LE(i + j * 2);
      sum += v * v;
    }
    out.push(Math.sqrt(sum / size));
  }
  return out;
}

/** Kembalikan titik potong (detik) di antara `weights.length` baris. */
export function findLineBoundaries(pcm: Buffer, sampleRate: number, weights: number[]): number[] {
  const rms = frameLoudness(pcm, sampleRate);
  const loud = rms.map((r) => r >= SILENCE_RMS);
  const first = loud.indexOf(true);
  const last = loud.lastIndexOf(true);
  if (first < 0 || weights.length < 2) return [];

  const gaps: Gap[] = [];
  let runStart = -1;
  for (let i = first; i <= last; i++) {
    if (!loud[i]) {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      if ((i - runStart) * FRAME_SECONDS >= MIN_GAP_SECONDS) {
        gaps.push({ start: runStart * FRAME_SECONDS, end: i * FRAME_SECONDS });
      }
      runStart = -1;
    }
  }

  const speechStart = first * FRAME_SECONDS;
  const speechLength = (last - first) * FRAME_SECONDS;
  const total = weights.reduce((a, b) => a + b, 0);
  const cuts: number[] = [];
  let cumulative = 0;
  let after = speechStart;
  for (let k = 0; k < weights.length - 1; k++) {
    cumulative += weights[k];
    const expected = speechStart + (speechLength * cumulative) / total;
    // Skor: jarak ke perkiraan, dikurangi bonus untuk jeda yang panjang.
    let best: { at: number; score: number } | undefined;
    for (const gap of gaps) {
      const mid = (gap.start + gap.end) / 2;
      if (mid <= after + 0.3) continue;
      const score = Math.abs(mid - expected) - 4 * (gap.end - gap.start);
      if (!best || score < best.score) best = { at: mid, score };
    }
    const cut = best && best.score < 1.5 ? best.at : Math.max(expected, after + 0.3);
    cuts.push(cut);
    after = cut;
  }
  return cuts;
}

/** Potong PCM pada titik-titik `cuts` (detik). */
export function slicePcm(pcm: Buffer, sampleRate: number, cuts: number[]): Buffer[] {
  const points = [0, ...cuts.map((s) => Math.round(s * sampleRate) * 2), pcm.length];
  return points.slice(0, -1).map((start, i) => pcm.subarray(start, points[i + 1]));
}
