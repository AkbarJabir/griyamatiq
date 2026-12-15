import { connection } from "next/server";
import { renderBrochure } from "@/lib/office/brochure-image";
import { getState } from "@/lib/office/store";

/** Brosur aktif sebagai gambar PNG. `?opt=0|1` = pilihan desain (kosong = yang dipilih sales), `?download=1` untuk mengunduh. */
export async function GET(request: Request) {
  await connection();
  const { listing, brochure, bossName } = getState();
  if (!listing || !brochure) return new Response("Belum ada brosur", { status: 404 });
  const params = new URL(request.url).searchParams;
  const opt = params.has("opt") ? Number(params.get("opt")) : undefined;
  if (opt !== undefined && !(Number.isInteger(opt) && brochure.options?.[opt])) return new Response("Pilihan desain tidak ada", { status: 400 });

  // Dirender penuh dulu agar error desain muncul sebagai pesan, bukan koneksi terputus.
  let png: ArrayBuffer;
  try {
    png = await (await renderBrochure(listing, brochure, bossName, opt)).arrayBuffer();
  } catch (err) {
    console.error("Gagal merender brosur:", err);
    return new Response(`Gagal merender brosur: ${err instanceof Error ? err.message : err}`, { status: 500 });
  }
  const headers = new Headers({ "Content-Type": "image/png", "Cache-Control": "no-store" });
  if (params.has("download")) {
    headers.set("Content-Disposition", `attachment; filename="brosur-v${brochure.version}.png"`);
  }
  return new Response(png, { headers });
}
