import { connection } from "next/server";
import { photos } from "@/lib/office/store";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await ctx.params;
  const photo = photos().get(id);
  if (!photo) return new Response("Foto tidak ditemukan", { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: { "Content-Type": photo.mimeType, "Cache-Control": "private, max-age=3600" },
  });
}
