/**
 * Gemini adapter. Returns parsed JSON or throws; callers fall back to the
 * editable template on any failure. Never used for prices, fees or payouts.
 */
export interface AiClient {
  readonly enabled: boolean;
  generateJson(prompt: string, schema: object, media?: { mimeType: string; data: string }): Promise<unknown>;
}

export interface GeminiOptions {
  apiKey: string;
  model: string;
  /** Tried in order when the main model is overloaded, rate-limited or retired. */
  fallbackModels?: string[];
  /** Overall budget across every attempt. */
  timeoutMs: number;
  disabled: boolean;
}

export class AiUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiUnavailable";
  }
}

/** Overloaded (503), rate-limited (429) or unavailable-model (404) errors are worth a different model. */
export function isRetryable(error: unknown): boolean {
  const text = String((error as { status?: unknown })?.status ?? "") + " " + String((error as Error)?.message ?? "");
  return /\b(503|429|404)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|NOT_FOUND|overloaded|high demand/i.test(text);
}

/** The models to try, main model first, without duplicates. */
export function modelChain(options: Pick<GeminiOptions, "model" | "fallbackModels">): string[] {
  return [...new Set([options.model, ...(options.fallbackModels ?? [])].filter(Boolean))];
}

export function createGeminiClient(options: GeminiOptions, log: (message: string) => void = () => {}): AiClient {
  const enabled = !options.disabled && Boolean(options.apiKey);
  let client: Promise<any> | undefined;

  return {
    enabled,
    async generateJson(prompt, schema, media) {
      if (!enabled) throw new AiUnavailable("AI is turned off.");
      client ??= import("@google/genai").then(({ GoogleGenAI }) => new GoogleGenAI({ apiKey: options.apiKey }));
      const ai = await client;
      const deadline = Date.now() + options.timeoutMs;
      let lastError: unknown = new AiUnavailable("AI timed out.");
      for (const model of modelChain(options)) {
        const remaining = deadline - Date.now();
        if (remaining < 1500) break;
        // One slow model must not starve the fallbacks: cap each attempt at under half the budget.
        const attemptMs = Math.min(remaining, Math.max(6000, Math.round(options.timeoutMs * 0.45)));
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), attemptMs);
        try {
          const response = await Promise.race([
            ai.models.generateContent({
              model,
              contents: media ? [{ inlineData: media }, { text: prompt }] : prompt,
              config: {
                responseMimeType: "application/json",
                // Standard JSON Schema (lowercase types); validated again by the caller.
                responseJsonSchema: schema,
                temperature: 0.7,
                // Structured drafting doesn't need long reasoning; minimal thinking keeps replies to a few seconds.
                thinkingConfig: { thinkingLevel: "MINIMAL" },
                abortSignal: controller.signal,
              },
            }),
            new Promise((_, reject) => controller.signal.addEventListener("abort",
              () => reject(new AiUnavailable("AI timed out.")))),
          ]);
          const text = (response as { text?: string }).text;
          if (!text) throw new AiUnavailable("AI returned no content.");
          return JSON.parse(text);
        } catch (error) {
          lastError = error;
          if (!isRetryable(error) && !(error instanceof AiUnavailable && /timed out/.test(error.message))) throw error;
          log(`Gemini model ${model} unavailable, trying the next one: ${String((error as Error).message).slice(0, 120)}`);
        } finally {
          clearTimeout(timer);
        }
      }
      throw lastError;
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
