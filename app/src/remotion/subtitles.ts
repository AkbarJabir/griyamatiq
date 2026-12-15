/**
 * Subtitle dari naskah VO. Tidak ada cap waktu per kata dari TTS, jadi naskah dipecah per frasa (tanda baca,
 * maks. ±6 kata) lalu waktunya dibagi sesuai panjang ucapan. Angka yang ditulis sebagai kata ("delapan ratus
 * lima puluh juta") ditampilkan sebagai angka ("850 juta") agar mudah dibaca sekilas.
 */

const UNITS: Record<string, number> = {
  nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9,
  sepuluh: 10, sebelas: 11, seratus: 100,
};
const MODIFIERS = new Set(["belas", "puluh", "ratus", "ribu", "seribu"]);
/** Kata yang tidak boleh dipisah dari angka di depannya saat frasa dipotong. */
const STICKY = new Set(["koma", "juta", "miliar", "ribu", "persen", "persegi", "meter"]);

const bare = (word: string) => word.toLowerCase().replace(/[^a-z]/g, "");
const isNumberWord = (word: string) => bare(word) in UNITS || MODIFIERS.has(bare(word));
const hasTrailingPunct = (word: string) => /[^\p{L}\p{N}]$/u.test(word);

/** Ubah satu rangkaian kata angka menjadi bilangan, mis. ["delapan","ratus","lima","puluh"] → 850. */
function parseNumber(words: string[]): number {
  let total = 0;
  let current = 0;
  let last = 0;
  for (const w of words.map(bare)) {
    if (w in UNITS) {
      last = UNITS[w];
      current += last;
    } else if (w === "belas") {
      current += 10;
      last = 0;
    } else if (w === "puluh") {
      current += last * 9;
      last = 0;
    } else if (w === "ratus") {
      current += last * 99;
      last = 0;
    } else if (w === "ribu") {
      total += (current || 1) * 1000;
      current = 0;
      last = 0;
    } else if (w === "seribu") {
      total += 1000;
      last = 0;
    }
  }
  return total + current;
}

/** "Rumah dua lantai, cicilan lima koma dua juta per bulan" → "Rumah 2 lantai, cicilan 5,2 juta per bulan". */
export function numeralize(text: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    if (!isNumberWord(words[i]) || bare(words[i]) in MODIFIERS && bare(words[i]) !== "seribu") {
      out.push(words[i++]);
      continue;
    }
    const run: string[] = [];
    // Rangkaian berhenti setelah kata yang berakhir tanda baca ("dua," tidak menyambung ke kata berikutnya).
    while (i < words.length && isNumberWord(words[i])) {
      run.push(words[i++]);
      if (hasTrailingPunct(run.at(-1)!)) break;
    }
    let value = String(parseNumber(run));
    let tail = run.at(-1)!.match(/[^\p{L}\p{N}]+$/u)?.[0] ?? "";
    // Desimal: "lima koma dua" → "5,2"
    if (!tail && bare(words[i] ?? "") === "koma" && bare(words[i + 1] ?? "") in UNITS) {
      i++;
      let decimals = "";
      while (i < words.length && bare(words[i]) in UNITS && UNITS[bare(words[i])] < 10) {
        decimals += UNITS[bare(words[i])];
        tail = words[i].match(/[^\p{L}\p{N}]+$/u)?.[0] ?? "";
        i++;
        if (tail) break;
      }
      value += `,${decimals}`;
    }
    const lead = run[0].match(/^[^\p{L}\p{N}]+/u)?.[0] ?? "";
    out.push(lead + value + tail);
  }
  return out.join(" ").replace(/\bmeter persegi\b/gi, "m²");
}

export type Caption = { text: string; from: number; to: number };

/** Pecah naskah VO menjadi potongan subtitle dengan waktu (detik, relatif terhadap awal suara). */
export function buildCaptions(spoken: string, seconds: number, maxWords = 6): Caption[] {
  const words = spoken.split(/\s+/).filter(Boolean);
  const chunks: string[][] = [];
  let chunk: string[] = [];
  const shown = (c: string[]) => numeralize(c.join(" ")).split(" ").length;
  words.forEach((word, i) => {
    chunk.push(word);
    const next = words[i + 1];
    const endOfPhrase = hasTrailingPunct(word);
    // Jangan potong di tengah angka ("delapan ratus | lima puluh juta").
    const glued = next !== undefined && (isNumberWord(next) || STICKY.has(bare(next))) && isNumberWord(word);
    if (!next || endOfPhrase || (shown(chunk) >= maxWords && !glued)) {
      chunks.push(chunk);
      chunk = [];
    }
  });

  // Gabungkan potongan yang terlalu pendek (1 kata) ke potongan sebelumnya agar tidak berkedip.
  const merged = chunks.reduce<string[][]>((acc, c) => {
    if (acc.length && shown(c) === 1 && shown(acc.at(-1)!) <= maxWords) acc.at(-1)!.push(...c);
    else acc.push([...c]);
    return acc;
  }, []);

  // Bobot = panjang ucapan + jeda setelah tanda baca.
  const weight = (c: string[]) => c.join(" ").length + (hasTrailingPunct(c.at(-1)!) ? 4 : 0);
  const total = merged.reduce((sum, c) => sum + weight(c), 0) || 1;
  let at = 0;
  return merged.map((c) => {
    const from = at;
    at += (weight(c) / total) * seconds;
    return { text: numeralize(c.join(" ")), from, to: at };
  });
}
