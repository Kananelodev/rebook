/**
 * Gemini adapter. Returns parsed JSON or throws; callers fall back to the
 * editable template on any failure. Never used for prices, fees or payouts.
 */
export interface AiClient {
  readonly enabled: boolean;
  generateJson(prompt: string, schema: object): Promise<unknown>;
}

export interface GeminiOptions {
  apiKey: string;
  model: string;
  timeoutMs: number;
  disabled: boolean;
}

export class AiUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiUnavailable";
  }
}

export function createGeminiClient(options: GeminiOptions): AiClient {
  const enabled = !options.disabled && Boolean(options.apiKey);
  let client: Promise<any> | undefined;

  return {
    enabled,
    async generateJson(prompt, schema) {
      if (!enabled) throw new AiUnavailable("AI is turned off.");
      client ??= import("@google/genai").then(({ GoogleGenAI }) => new GoogleGenAI({ apiKey: options.apiKey }));
      const ai = await client;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), options.timeoutMs);
      try {
        const response = await Promise.race([
          ai.models.generateContent({
            model: options.model,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              // Standard JSON Schema (lowercase types); validated again by the caller.
              responseJsonSchema: schema,
              temperature: 0.7,
              abortSignal: controller.signal,
            },
          }),
          new Promise((_, reject) => controller.signal.addEventListener("abort",
            () => reject(new AiUnavailable("AI timed out.")))),
        ]);
        const text = (response as { text?: string }).text;
        if (!text) throw new AiUnavailable("AI returned no content.");
        return JSON.parse(text);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** A stand-in for tests: returns the given value, or throws it if it is an Error. */
export function createFakeAi(result: unknown | (() => unknown)): AiClient {
  return {
    enabled: true,
    async generateJson() {
      const value = typeof result === "function" ? (result as () => unknown)() : result;
      if (value instanceof Error) throw value;
      return value;
    },
  };
}

export const disabledAi: AiClient = {
  enabled: false,
  async generateJson() {
    throw new AiUnavailable("AI is turned off.");
  },
};
