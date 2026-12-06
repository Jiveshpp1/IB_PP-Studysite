"use strict";

require("dotenv").config({ quiet: true });

const DEFAULT_TIMEOUT_MS = 20000;
const DEFAULT_ORDER = ["groq", "gemini", "openrouter"];
const PROVIDER_NAMES = {
  groq: "Groq",
  gemini: "Google Gemini",
  google: "Google Gemini",
  openrouter: "OpenRouter",
  router: "OpenRouter",
};

class AiProviderError extends Error {
  constructor(message, failures = []) {
    super(message);
    this.name = "AiProviderError";
    this.failures = failures;
  }
}

function providerOrder(env) {
  const configured = String(env.AI_PROVIDER_ORDER || DEFAULT_ORDER.join(","))
    .split(",")
    .map(name => name.trim().toLowerCase())
    .filter(Boolean);
  const normalized = configured.map(name => name === "google" ? "gemini" : name === "router" ? "openrouter" : name);
  const valid = normalized.filter((name, index) =>
    Object.hasOwn(PROVIDER_NAMES, name) && normalized.indexOf(name) === index
  );
  return [...valid, ...DEFAULT_ORDER.filter(name => !valid.includes(name))];
}

function readErrorMessage(data) {
  return data?.error?.message || data?.message || "Provider returned an error.";
}

function createAiService(env = process.env, fetchImpl = (...args) => fetch(...args)) {
  const timeoutMs = Math.max(1000, Number(env.AI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS);
  const configuredProviders = {
    groq: {
      name: PROVIDER_NAMES.groq,
      key: env.GROQ_API_KEY,
      model: env.GROQ_MODEL || "openai/gpt-oss-20b",
    },
    gemini: {
      name: PROVIDER_NAMES.gemini,
      key: env.GEMINI_API_KEY || env.GOOGLE_GEMINI_API_KEY || env.GOOGLE_API_KEY,
      model: env.GEMINI_MODEL || env.GOOGLE_GEMINI_MODEL || "gemini-2.5-flash",
    },
    openrouter: {
      name: PROVIDER_NAMES.openrouter,
      key: env.OPENROUTER_API_KEY,
      model: env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
    },
  };
  const order = providerOrder(env);
  const providers = order.map(name => configuredProviders[name]).filter(provider => provider?.key);

  async function postJson(provider, url, body, extraHeaders = {}) {
    const { skipBearer, ...headers } = extraHeaders;
    let response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        headers: {
          ...(!skipBearer ? { Authorization: `Bearer ${provider.key}` } : {}),
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const failure = new Error(error.name === "TimeoutError" || error.name === "AbortError"
        ? "request timed out"
        : "network request failed");
      failure.retryable = true;
      throw failure;
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(readErrorMessage(data));
      error.status = response.status;
      error.retryable = response.status === 408 || response.status === 429 || response.status >= 500;
      throw error;
    }
    return data;
  }

  async function answerWith(provider, messages, systemPrompt, maxTokens) {
    if (provider === configuredProviders.gemini) {
      const contents = messages.map(message => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      }));
      const data = await postJson(
        provider,
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.key)}`,
        {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { maxOutputTokens: maxTokens },
        },
        { skipBearer: true },
      );
      const answer = data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();
      if (!answer) throw new Error("Google Gemini returned an empty answer.");
      return answer;
    }

    const data = await postJson(
      provider,
      provider === configuredProviders.groq
        ? "https://api.groq.com/openai/v1/chat/completions"
        : "https://openrouter.ai/api/v1/chat/completions",
      {
        model: provider.model,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
        max_tokens: maxTokens,
      },
      provider === configuredProviders.openrouter
        ? { "HTTP-Referer": env.APP_URL || "http://localhost:3000", "X-Title": "Study Space" }
        : {},
    );
    const answer = data.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) throw new Error(`${provider.name} returned an empty answer.`);
    return answer.trim();
  }

  async function answerMessages(inputMessages, systemPrompt = "You are a clear, supportive study assistant. Help students understand concepts step by step.", options = {}) {
    if (!Array.isArray(inputMessages) || inputMessages.length === 0) {
      throw new TypeError("At least one conversation message is required.");
    }
    const messages = inputMessages.map(message => {
      if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string" || !message.content.trim()) {
        throw new TypeError("Conversation messages must have a user or assistant role and non-empty text.");
      }
      return { role: message.role, content: message.content.trim() };
    });
    if (!providers.length) {
      throw new AiProviderError("No AI providers are configured. Add GROQ_API_KEY, GEMINI_API_KEY, or OPENROUTER_API_KEY to the server environment.");
    }
    const requestedTokens = Number(options.maxTokens);
    const maxTokens = Number.isInteger(requestedTokens) ? Math.min(6000, Math.max(1200, requestedTokens)) : 1200;

    const failures = [];
    for (const provider of providers) {
      try {
        const answer = await answerWith(provider, messages.slice(-20), systemPrompt, maxTokens);
        return { answer, provider: provider.name };
      } catch (error) {
        const reason = error.status === 429
          ? "rate limited"
          : error.status >= 500 || error.retryable
            ? "temporarily unavailable"
            : error.status
              ? `request rejected (HTTP ${error.status})`
              : "could not produce a response";
        failures.push({ provider: provider.name, reason });
        console.warn(`AI provider ${provider.name} ${reason}; trying the next configured provider.`);
      }
    }

    const summary = failures.map(failure => `${failure.provider}: ${failure.reason}`).join("; ");
    throw new AiProviderError(`All configured AI providers failed. ${summary}`, failures);
  }

  function getStatus() {
    return {
      order: order.map(name => PROVIDER_NAMES[name]),
      providers: order.map(name => ({
        name: PROVIDER_NAMES[name],
        configured: Boolean(configuredProviders[name]?.key),
      })),
      available: providers.length > 0,
    };
  }

  return { answerMessages, getStatus };
}

const defaultService = createAiService();

module.exports = {
  AiProviderError,
  createAiService,
  answerMessages: (...args) => defaultService.answerMessages(...args),
  getStatus: () => defaultService.getStatus(),
};
