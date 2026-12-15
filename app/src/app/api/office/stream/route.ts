import { connection } from "next/server";
import { ensureTelegram } from "@/lib/office/engine";
import { getState, subscribe } from "@/lib/office/store";
import type { OfficeState } from "@/lib/office/types";

/** Server-Sent Events: kirim seluruh state kantor setiap kali ada perubahan. */
export async function GET(request: Request) {
  await connection();
  ensureTelegram();
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (state: OfficeState) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(state)}\n\n`));
        } catch {
          cleanup();
        }
      };
      const unsubscribe = subscribe(send);
      // Komentar berkala agar koneksi tidak diputus karena dianggap diam.
      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          cleanup();
        }
      }, 15_000);
      cleanup = () => {
        unsubscribe();
        clearInterval(keepAlive);
      };
      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
      send(getState());
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
