import { formatRupiahShort } from "@/lib/format";
import type { Listing } from "./types";

/**
 * Alat demo: pembeli simulasi dengan naskah tetap, supaya pola "banyak yang tanya cicilan" selalu muncul
 * dan demo bisa diulang. Yang menjawab tetap Agen CS sungguhan (AI).
 * Angka mengikuti harga listing agar tetap masuk akal bila listing diganti.
 */
export type BuyerScript = { id: string; name: string; messages: string[] };

const roundTo = (value: number, step: number) => Math.max(step, Math.round(value / step) * step);

/** Tanpa harga di listing, pembeli simulasi menanyakan harganya, seperti pembeli sungguhan. */
export function buyerScripts(listing: Listing): BuyerScript[] {
  const price = listing.price;
  const budgetFit = price ? formatRupiahShort(roundTo(price, 10_000_000)) : undefined;
  const budgetLow = price ? formatRupiahShort(roundTo(price * 0.47, 50_000_000)) : undefined;
  return [
    {
      id: "dimas",
      name: "Pak Dimas",
      messages: [
        `Sore, rumah di ${listing.location} masih ada? Kalau KPR cicilannya kira-kira berapa?`,
        budgetFit
          ? `Budget saya sekitar ${budgetFit}, mau beli bulan ini. Bisa survei Sabtu ini?`
          : "Harganya berapa ya? Kalau cocok, mau beli bulan ini. Bisa survei Sabtu ini?",
      ],
    },
    {
      id: "sari",
      name: "Bu Sari",
      messages: ["Masih ada rumahnya? Bisa KPR?", "Kira-kira cicilannya berapa ya per bulan? Rencana beli 2 bulan lagi."],
    },
    {
      id: "andi",
      name: "Mas Andi",
      messages: ["Halo, kalau KPR DP-nya berapa?", "Cicilan per bulannya berapa? Mungkin 3 bulan lagi, nunggu bonus."],
    },
    {
      id: "joko",
      name: "Pak Joko",
      messages: budgetLow
        ? [`${budgetLow} boleh?`, "Wah kemahalan buat saya. Ya sudah, makasih."]
        : ["Harganya berapa dulu, Mas? Kalau cocok saya lanjut survei.", "Oh begitu. Nanti saya kabari, makasih."],
    },
  ];
}
