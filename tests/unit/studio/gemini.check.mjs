import assert from "node:assert/strict";
import test from "node:test";
import { createGeminiClient, isRetryable, modelChain } from "../../../api/adapters/ai/gemini.ts";

test("overloaded, rate-limited and retired models are worth trying the next model", () => {
  for (const message of [
    '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}',
    '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}',
    '{"error":{"code":404,"message":"models/gemini-2.5-flash is no longer available to new users.","status":"NOT_FOUND"}}',
  ]) assert.equal(isRetryable(new Error(message)), true, message);
  for (const message of ['{"error":{"code":400,"message":"API key not valid.","status":"INVALID_ARGUMENT"}}', "Unexpected token in JSON"]) {
    assert.equal(isRetryable(new Error(message)), false, message);
  }
});

test("the model chain starts with the main model and has no duplicates", () => {
  assert.deepEqual(modelChain({ model: "a", fallbackModels: ["b", "a", "", "c"] }), ["a", "b", "c"]);
  assert.deepEqual(modelChain({ model: "a" }), ["a"]);
});

test("without a key or when disabled, the client is off and never calls out", async () => {
  for (const options of [{ apiKey: "", disabled: false }, { apiKey: "k", disabled: true }]) {
    const ai = createGeminiClient({ ...options, model: "m", timeoutMs: 1000 });
    assert.equal(ai.enabled, false);
    await assert.rejects(ai.generateJson("x", {}), { name: "AiUnavailable" });
  }
});
