import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { geminiGenerateText } from "@/lib/geminiClient";

const realFetch = globalThis.fetch;
const realKey = process.env.GEMINI_API_KEY;

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = realKey;
});

describe("Gemini outside new companies is switched off", () => {
  it("sends nothing to Google even when a key is set", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response("{}");
    };
    const text = await geminiGenerateText({ prompt: "hello" });
    assert.equal(text.ok, false);
    assert.equal(calls, 0);
  });
});
