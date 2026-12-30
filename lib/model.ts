import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { LanguageModel } from "ai";

export type AIConfig = {
  ai_provider?: string;
  ai_model?: string;
  ai_base_url?: string;
  ai_api_key?: string;
};

export type ResolvedAIConfig = {
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
  isLocal: boolean;
  label: string;
};

export function resolveAIConfig(cfg?: AIConfig): ResolvedAIConfig {
  const provider = (cfg?.ai_provider?.trim() || process.env.AI_PROVIDER || "google").toLowerCase();
  const model = cfg?.ai_model?.trim() || process.env.AI_MODEL?.trim() || "";
  const baseUrl = (cfg?.ai_base_url?.trim() || process.env.AI_BASE_URL?.trim() || "").replace(/\/+$/, "");
  const apiKey = cfg?.ai_api_key?.trim() || process.env.AI_API_KEY?.trim() || "";

  if (provider === "local") {
    const enabled = Boolean(baseUrl && model);
    return {
      provider: "local",
      model,
      baseUrl,
      apiKey,
      enabled,
      isLocal: true,
      label: model || "IA Local",
    };
  }

  const enabled = Boolean(apiKey);
  const label =
    provider === "openai"
      ? model || "OpenAI"
      : provider === "anthropic"
        ? model || "Anthropic"
        : model || "Gemini";

  return { provider, model, baseUrl, apiKey, enabled, isLocal: false, label };
}

export function getModel(cfg?: AIConfig): LanguageModel {
  const r = resolveAIConfig(cfg);
  if (!r.enabled) {
    throw new Error("Nenhuma IA configurada para esta empresa.");
  }

  switch (r.provider) {
    case "local": {
      const openaiCompat = createOpenAI({
        baseURL: r.baseUrl,
        apiKey: r.apiKey || "local-no-key",
      });
      // Usa /v1/chat/completions para compatibilidade com Ollama, vLLM e llama.cpp
      return openaiCompat.chat(r.model);
    }
    case "openai":
      return createOpenAI({ apiKey: r.apiKey })(r.model || "gpt-4o-mini");
    case "anthropic":
      return createAnthropic({ apiKey: r.apiKey })(r.model || "claude-3-5-haiku-latest");
    default:
      return createGoogleGenerativeAI({ apiKey: r.apiKey })(r.model || "gemini-2.0-flash");
  }
}
