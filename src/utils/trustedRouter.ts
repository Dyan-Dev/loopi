export const TRUSTEDROUTER_DEFAULT_BASE_URL = "https://api.trustedrouter.com/v1";
export const TRUSTEDROUTER_DEFAULT_MODEL = "trustedrouter/auto";

export interface TrustedRouterModelOption {
  id: string;
  name: string;
  contextLength?: number;
}

export const TRUSTEDROUTER_PRESET_MODELS: TrustedRouterModelOption[] = [
  { id: "trustedrouter/auto", name: "TrustedRouter Auto" },
  { id: "trustedrouter/zdr", name: "TrustedRouter Zero Data Retention" },
  { id: "trustedrouter/e2e", name: "TrustedRouter End-to-End Encrypted" },
  { id: "trustedrouter/fast", name: "TrustedRouter Fast" },
  { id: "trustedrouter/cheap", name: "TrustedRouter Cheap" },
  { id: "trustedrouter/free", name: "TrustedRouter Free" },
];

export const TRUSTEDROUTER_FALLBACK_MODELS: TrustedRouterModelOption[] = [
  ...TRUSTEDROUTER_PRESET_MODELS,
  { id: "anthropic/claude-sonnet-4.6", name: "Claude Sonnet 4.6" },
  { id: "openai/gpt-5.4", name: "GPT-5.4" },
  { id: "google/gemini-2.5-pro", name: "Gemini 2.5 Pro" },
];

const PRESET_ORDER = new Map<string, number>(
  TRUSTEDROUTER_PRESET_MODELS.map((preset, index) => [preset.id, index])
);

export function normalizeTrustedRouterBaseUrl(baseUrl?: string): string {
  const trimmed = baseUrl?.trim();
  return (trimmed || TRUSTEDROUTER_DEFAULT_BASE_URL).replace(/\/+$/, "");
}

interface RawTrustedRouterModel {
  id?: unknown;
  name?: unknown;
  context_length?: unknown;
  trustedrouter?: {
    configuration_hidden?: unknown;
    internal_only?: unknown;
    supports_chat?: unknown;
  };
}

/**
 * Parse and filter a TrustedRouter /v1/models payload into visible chat models,
 * placing core routing presets first and deduplicating by model ID.
 */
export function parseTrustedRouterModelsResponse(payload: unknown): TrustedRouterModelOption[] {
  if (!payload || typeof payload !== "object") return [];
  const data = (payload as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];

  const seen = new Set<string>();
  const presets: TrustedRouterModelOption[] = [];
  const others: TrustedRouterModelOption[] = [];

  for (const entry of data as RawTrustedRouterModel[]) {
    if (!entry || typeof entry.id !== "string") continue;
    const id = entry.id.trim();
    if (!id || seen.has(id)) continue;

    const meta = entry.trustedrouter;
    if (meta && typeof meta === "object") {
      if (meta.configuration_hidden === true || meta.internal_only === true) continue;
      if (meta.supports_chat === false) continue;
    }

    seen.add(id);
    const name = typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : id;
    const contextLength =
      typeof entry.context_length === "number" && Number.isFinite(entry.context_length)
        ? entry.context_length
        : undefined;

    const option: TrustedRouterModelOption = {
      id,
      name,
      ...(contextLength !== undefined ? { contextLength } : {}),
    };

    if (PRESET_ORDER.has(id)) {
      presets.push(option);
    } else {
      others.push(option);
    }
  }

  presets.sort((a, b) => (PRESET_ORDER.get(a.id) ?? 999) - (PRESET_ORDER.get(b.id) ?? 999));

  return [...presets, ...others];
}
