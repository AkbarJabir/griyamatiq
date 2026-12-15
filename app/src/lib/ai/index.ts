import "server-only";
import { CopilotProvider } from "./copilot";
import type { AiProvider, GenerateRequest } from "./types";

export type { AiImage, AiProvider, GenerateRequest } from "./types";

let provider: AiProvider | undefined;

/** Pilih penyedia AI lewat env `AI_PROVIDER`. Tambah penyedia baru di sini. */
export function getAi(): AiProvider {
  if (provider) return provider;
  const name = process.env.AI_PROVIDER || "copilot";
  switch (name) {
    case "copilot":
      provider = new CopilotProvider();
      break;
    default:
      throw new Error(`AI_PROVIDER "${name}" belum didukung.`);
  }
  return provider;
}

/** Minta jawaban berbentuk JSON lalu parse. Toleran terhadap pembungkus ```json. */
export async function generateJson<T>(req: GenerateRequest): Promise<T> {
  const text = await getAi().generate({
    ...req,
    system: `${req.system}\n\nBalas HANYA dengan JSON valid, tanpa teks lain.`,
  });
  const start = text.search(/[[{]/);
  const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  if (start === -1 || end < start) throw new Error(`Jawaban AI bukan JSON: ${text.slice(0, 200)}`);
  return JSON.parse(text.slice(start, end + 1)) as T;
}
