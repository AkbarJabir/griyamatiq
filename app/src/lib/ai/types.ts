export type AiImage = {
  /** Base64 tanpa prefix "data:" */
  data: string;
  mimeType: string;
};

export type GenerateRequest = {
  system: string;
  prompt: string;
  images?: AiImage[];
  timeoutMs?: number;
};

/** Kontrak yang wajib dipenuhi setiap penyedia AI (Copilot, Gemini, OpenAI, dst). */
export interface AiProvider {
  readonly name: string;
  generate(req: GenerateRequest): Promise<string>;
}
