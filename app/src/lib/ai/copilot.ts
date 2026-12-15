import { CopilotClient } from "@github/copilot-sdk";
import type { AiProvider, GenerateRequest } from "./types";

const DEFAULT_MODEL = "claude-haiku-5.5";
const DEFAULT_TIMEOUT_MS = 90_000;

// Disimpan di globalThis agar hot reload saat `next dev` tidak membuat proses CLI baru terus-menerus.
const globalForCopilot = globalThis as unknown as {
  copilotCliClient?: Promise<CopilotClient>;
};

function getClient(): Promise<CopilotClient> {
  if (!globalForCopilot.copilotCliClient) {
    // Mode bawaan ("copilot-cli") dipakai karena hanya mode ini yang membaca login
    // `npx @github/copilot login` dari Windows Credential Manager. Mode "empty" mematikannya.
    const client = new CopilotClient({ logLevel: "error" });
    globalForCopilot.copilotCliClient = client
      .start()
      .then(() => client)
      .catch((err) => {
        globalForCopilot.copilotCliClient = undefined;
        throw err;
      });
  }
  return globalForCopilot.copilotCliClient;
}

export class CopilotProvider implements AiProvider {
  readonly name = "copilot";

  constructor(private readonly model = process.env.AI_MODEL || DEFAULT_MODEL) {}

  async generate(req: GenerateRequest): Promise<string> {
    try {
      return await this.generateOnce(req);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/OAuth token|HMAC key|not authenticated|login/i.test(message)) {
        throw new Error(
          "Belum login Copilot. Jalankan sekali di terminal: npx @github/copilot login, lalu restart npm run dev.",
        );
      }
      throw err;
    }
  }

  private async generateOnce(req: GenerateRequest): Promise<string> {
    const client = await getClient();
    const session = await client.createSession({
      model: this.model,
      availableTools: [],
      systemMessage: { mode: "replace", content: req.system },
      // Agen hanya menulis teks: matikan fitur CLI yang tidak perlu (setara mode "empty").
      skipCustomInstructions: true,
      enableSkills: false,
      enableSessionStore: false,
      enableFileHooks: false,
      enableHostGitOperations: false,
      enableSessionTelemetry: false,
      memory: { enabled: false },
      onPermissionRequest: () => ({ kind: "reject", feedback: "Tools tidak diizinkan." }),
    });

    try {
      const reply = await session.sendAndWait(
        {
          prompt: req.prompt,
          attachments: req.images?.map((img, i) => ({
            type: "blob" as const,
            data: img.data,
            mimeType: img.mimeType,
            displayName: `foto-${i + 1}`,
          })),
        },
        req.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      );
      const content = reply?.data.content?.trim();
      if (!content) throw new Error("AI tidak mengembalikan jawaban.");
      return content;
    } finally {
      await session.disconnect().catch(() => {});
      await client.deleteSession(session.sessionId).catch(() => {});
    }
  }
}
