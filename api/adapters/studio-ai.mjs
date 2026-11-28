/** Optional server-side provider. The demo defaults to local templates. */
export function configuredStudioGenerator(env = process.env, fetchImpl = fetch) {
  const { REBOOK_STUDIO_AI, OPENAI_API_KEY, OPENAI_STUDIO_MODEL } = env;
  if (REBOOK_STUDIO_AI !== "on" || !OPENAI_API_KEY || !OPENAI_STUDIO_MODEL) return undefined;

  return async ({ instructions, project }) => {
    const response = await fetchImpl("https://api.openai.com/v1/responses", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: {
        authorization: `Bearer ${OPENAI_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: OPENAI_STUDIO_MODEL,
        instructions,
        input: JSON.stringify(project),
        store: false,
        max_output_tokens: 1000,
        text: { format: { type: "json_object" } },
      }),
    });
    if (!response.ok) throw new Error("Studio provider unavailable");
    const result = await response.json();
    if (result.status !== "completed") throw new Error("Studio provider output incomplete");
    const text = result.output.flatMap((item) => item.content ?? [])
      .filter((item) => item.type === "output_text").map((item) => item.text).join("");
    return JSON.parse(text);
  };
}
