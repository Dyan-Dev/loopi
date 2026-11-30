import {
  normalizeTrustedRouterBaseUrl,
  parseTrustedRouterModelsResponse,
  TRUSTEDROUTER_FALLBACK_MODELS,
  type TrustedRouterModelOption,
} from "@utils/trustedRouter";
import axios from "axios";

export interface FetchTrustedRouterModelsResult {
  success: boolean;
  models: TrustedRouterModelOption[];
  source: "live" | "fallback";
  error?: string;
}

/**
 * Fetch live models from TrustedRouter's public keyless /v1/models endpoint.
 * Falls back to curated presets and popular models if the endpoint is unreachable.
 */
export async function fetchTrustedRouterModels(
  baseUrl?: string
): Promise<FetchTrustedRouterModelsResult> {
  const normalizedBaseUrl = normalizeTrustedRouterBaseUrl(
    baseUrl || process.env.TRUSTEDROUTER_BASE_URL
  );

  try {
    const response = await axios.get(`${normalizedBaseUrl}/models`, {
      headers: {
        Accept: "application/json",
      },
      timeout: 10000,
    });

    const models = parseTrustedRouterModelsResponse(response.data);
    if (models.length === 0) {
      return {
        success: false,
        models: [...TRUSTEDROUTER_FALLBACK_MODELS],
        source: "fallback",
        error: "TrustedRouter /v1/models returned no chat models",
      };
    }

    return {
      success: true,
      models,
      source: "live",
    };
  } catch (error) {
    return {
      success: false,
      models: [...TRUSTEDROUTER_FALLBACK_MODELS],
      source: "fallback",
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
