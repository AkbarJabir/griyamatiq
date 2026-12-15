import { readFile } from "node:fs/promises";
import { connection } from "next/server";
import { stripFile } from "@/lib/office/uploads";

/** Strip 3 cuplikan sebuah klip unggahan (PNG). */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await ctx.params;
  try {
    const png = await readFile(stripFile(id));
    return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" } });
  } catch {
    return new Response("Strip tidak ditemukan", { status: 404 });
  }
}
