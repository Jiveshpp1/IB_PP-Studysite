"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createAiService } = require("../ai_logic");

function jsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  };
}

test("falls through a rate-limited Groq request to Gemini", async () => {
  const requests = [];
  const service = createAiService({
    GROQ_API_KEY: "groq-test-key",
    GEMINI_API_KEY: "gemini-test-key",
    AI_PROVIDER_ORDER: "groq,gemini,openrouter",
  }, async (url, options) => {
    requests.push({ url, options });
    if (url.includes("groq.com")) {
      return jsonResponse(429, { error: { message: "rate limited" } });
    }
    return jsonResponse(200, {
      candidates: [{ content: { parts: [{ text: "Gemini backup response" }] } }],
    });
  });

  const result = await service.answerMessages([{ role: "user", content: "Explain photosynthesis." }]);

  assert.equal(result.answer, "Gemini backup response");
  assert.equal(result.provider, "Google Gemini");
  assert.equal(requests.length, 2);
  assert.match(requests[0].url, /api\.groq\.com/);
  assert.match(requests[1].url, /generativelanguage\.googleapis\.com/);
  assert.equal(requests[0].options.headers.Authorization, "Bearer groq-test-key");
  assert.equal(requests[1].options.headers.Authorization, undefined);
  assert.match(requests[1].url, /key=gemini-test-key/);
});

test("skips providers without keys and exposes only provider availability", () => {
  const service = createAiService({
    GROQ_API_KEY: "groq-test-key",
    AI_PROVIDER_ORDER: "gemini,groq,openrouter",
  }, async () => jsonResponse(200, { choices: [{ message: { content: "ok" } }] }));

  assert.deepEqual(service.getStatus(), {
    order: ["Google Gemini", "Groq", "OpenRouter"],
    providers: [
      { name: "Google Gemini", configured: false },
      { name: "Groq", configured: true },
      { name: "OpenRouter", configured: false },
    ],
    available: true,
  });
});

test("reports that AI is unavailable when no provider key exists", async () => {
  const service = createAiService({}, async () => {
    throw new Error("fetch should not be called");
  });

  await assert.rejects(
    service.answerMessages([{ role: "user", content: "Hello" }]),
    /AI study assistance is temporarily unavailable/
  );
});

test("supports a bounded larger response for batch study content", async () => {
  let requestBody;
  const service = createAiService({ GROQ_API_KEY: "groq-test-key" }, async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return jsonResponse(200, { choices: [{ message: { content: "generated" } }] });
  });

  await service.answerMessages(
    [{ role: "user", content: "Study material" }],
    "Generate a batch",
    { maxTokens: 9000 }
  );

  assert.equal(requestBody.max_tokens, 6000);
});

test("falls through transient provider errors and reports providers when all fail", async () => {
  const service = createAiService({
    GROQ_API_KEY: "groq-test-key",
    OPENROUTER_API_KEY: "router-test-key",
    AI_PROVIDER_ORDER: "groq,openrouter",
  }, async url => url.includes("groq.com")
    ? jsonResponse(503, { error: { message: "provider detail" } })
    : jsonResponse(429, { error: { message: "quota detail" } }));

  await assert.rejects(
    service.answerMessages([{ role: "user", content: "Hello" }]),
    error => {
      assert.match(error.message, /Groq: temporarily unavailable/);
      assert.match(error.message, /OpenRouter: rate limited/);
      assert.doesNotMatch(error.message, /provider detail|quota detail|test-key/);
      return true;
    }
  );
});
