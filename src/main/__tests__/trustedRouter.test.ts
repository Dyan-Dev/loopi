import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("axios");
vi.mock("@utils/logger", () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("@main/debugLogger", () => ({
  debugLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("@main/credentialsStore", () => ({
  getCredential: vi.fn(),
}));
vi.mock("@main/claudeCodeWorker", () => ({
  claudeCodeWorker: { send: vi.fn() },
}));

import { validateModelForAgents } from "@main/agentModelValidator";
import { getCredential } from "@main/credentialsStore";
import { AiStepHandler } from "@main/handlers/aiStepHandler";
import { callLLM } from "@main/llmClient";
import { fetchTrustedRouterModels } from "@main/trustedRouterModels";
import { WorkflowGenerator } from "@main/workflowGenerator";
import {
  normalizeTrustedRouterBaseUrl,
  parseTrustedRouterModelsResponse,
  TRUSTEDROUTER_DEFAULT_BASE_URL,
  TRUSTEDROUTER_DEFAULT_MODEL,
  TRUSTEDROUTER_FALLBACK_MODELS,
} from "@utils/trustedRouter";

const mockedAxios = vi.mocked(axios, true);
const mockedGetCredential = vi.mocked(getCredential);

describe("TrustedRouter provider", () => {
  const originalApiKey = process.env.TRUSTEDROUTER_API_KEY;
  const originalBaseUrl = process.env.TRUSTEDROUTER_BASE_URL;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.TRUSTEDROUTER_API_KEY;
    delete process.env.TRUSTEDROUTER_BASE_URL;
  });

  afterEach(() => {
    if (originalApiKey === undefined) delete process.env.TRUSTEDROUTER_API_KEY;
    else process.env.TRUSTEDROUTER_API_KEY = originalApiKey;

    if (originalBaseUrl === undefined) delete process.env.TRUSTEDROUTER_BASE_URL;
    else process.env.TRUSTEDROUTER_BASE_URL = originalBaseUrl;
  });

  describe("URL normalization & model catalog parsing", () => {
    it("normalizes default and trailing-slash base URLs", () => {
      expect(normalizeTrustedRouterBaseUrl()).toBe(TRUSTEDROUTER_DEFAULT_BASE_URL);
      expect(normalizeTrustedRouterBaseUrl("")).toBe(TRUSTEDROUTER_DEFAULT_BASE_URL);
      expect(normalizeTrustedRouterBaseUrl("https://api.trustedrouter.com/v1///")).toBe(
        TRUSTEDROUTER_DEFAULT_BASE_URL
      );
      expect(normalizeTrustedRouterBaseUrl("https://custom.trustedrouter.example/v1/")).toBe(
        "https://custom.trustedrouter.example/v1"
      );
    });

    it("filters hidden/internal/non-chat entries, deduplicates, and sorts presets first", () => {
      const parsed = parseTrustedRouterModelsResponse({
        data: [
          { id: "anthropic/claude-sonnet-4.6", name: "Claude Sonnet 4.6", context_length: 200000 },
          {
            id: "openai/text-embedding-3-small",
            name: "Embedding",
            trustedrouter: { supports_chat: false },
          },
          {
            id: "internal/hidden-model",
            name: "Hidden",
            trustedrouter: { configuration_hidden: true },
          },
          {
            id: "internal/only-model",
            name: "Internal",
            trustedrouter: { internal_only: true },
          },
          { id: "trustedrouter/free", name: "TrustedRouter Free" },
          { id: "trustedrouter/auto", name: "TrustedRouter Auto", context_length: 1048576 },
          { id: "trustedrouter/zdr", name: "TrustedRouter ZDR" },
          { id: "trustedrouter/auto", name: "Duplicate Auto" },
        ],
      });

      expect(parsed.map((m) => m.id)).toEqual([
        "trustedrouter/auto",
        "trustedrouter/zdr",
        "trustedrouter/free",
        "anthropic/claude-sonnet-4.6",
      ]);
      expect(parsed[0].contextLength).toBe(1048576);
      expect(parsed[3].contextLength).toBe(200000);
    });
  });

  describe("fetchTrustedRouterModels", () => {
    it("fetches keyless /v1/models and returns live models", async () => {
      mockedAxios.get.mockResolvedValueOnce({
        data: {
          data: [
            { id: "openai/gpt-5.4", name: "GPT-5.4" },
            { id: "trustedrouter/e2e", name: "TrustedRouter E2E" },
            { id: "trustedrouter/auto", name: "TrustedRouter Auto" },
          ],
        },
      });

      const result = await fetchTrustedRouterModels();

      expect(mockedAxios.get).toHaveBeenCalledWith(
        "https://api.trustedrouter.com/v1/models",
        expect.objectContaining({ timeout: 10000 })
      );
      expect(result.success).toBe(true);
      expect(result.source).toBe("live");
      expect(result.models.map((m) => m.id)).toEqual([
        "trustedrouter/auto",
        "trustedrouter/e2e",
        "openai/gpt-5.4",
      ]);
    });

    it("falls back to curated presets when the network request fails", async () => {
      mockedAxios.get.mockRejectedValueOnce(new Error("Network error"));

      const result = await fetchTrustedRouterModels("https://api.trustedrouter.com/v1/");

      expect(result.success).toBe(false);
      expect(result.source).toBe("fallback");
      expect(result.error).toContain("Network error");
      expect(result.models).toEqual(TRUSTEDROUTER_FALLBACK_MODELS);
    });
  });

  describe("callLLM", () => {
    it("routes chat completions using TRUSTEDROUTER_API_KEY and default model/baseUrl", async () => {
      process.env.TRUSTEDROUTER_API_KEY = "sk-tr-env-key";
      mockedAxios.post.mockResolvedValueOnce({
        data: { choices: [{ message: { content: "Hello from TrustedRouter" } }] },
      });

      const res = await callLLM({
        provider: "trustedrouter",
        messages: [{ role: "user", content: "Hi" }],
      });

      expect(res).toEqual({ success: true, response: "Hello from TrustedRouter" });
      expect(mockedAxios.post).toHaveBeenCalledWith(
        "https://api.trustedrouter.com/v1/chat/completions",
        expect.objectContaining({
          model: TRUSTEDROUTER_DEFAULT_MODEL,
          messages: [{ role: "user", content: "Hi" }],
        }),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer sk-tr-env-key",
            "HTTP-Referer": "https://loopi.dyan.live",
            "X-Title": "Loopi",
          }),
        })
      );
    });

    it("uses custom baseUrl, model, and saved credentialId when provided", async () => {
      mockedGetCredential.mockReturnValueOnce({
        id: "cred-tr",
        name: "My TrustedRouter",
        type: "trustedrouter",
        createdAt: "2026-11-30T00:00:00Z",
        updatedAt: "2026-11-30T00:00:00Z",
        data: { apiKey: "sk-tr-cred-key" },
      });
      mockedAxios.post.mockResolvedValueOnce({
        data: { choices: [{ message: { content: "Private reply" } }] },
      });

      const res = await callLLM({
        provider: "trustedrouter",
        credentialId: "cred-tr",
        model: "trustedrouter/zdr",
        baseUrl: "https://eu.trustedrouter.example/v1/",
        messages: [{ role: "user", content: "Secret" }],
      });

      expect(res).toEqual({ success: true, response: "Private reply" });
      expect(mockedAxios.post).toHaveBeenCalledWith(
        "https://eu.trustedrouter.example/v1/chat/completions",
        expect.objectContaining({ model: "trustedrouter/zdr" }),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer sk-tr-cred-key",
          }),
        })
      );
    });
  });

  describe("AiStepHandler.executeAiTrustedRouter", () => {
    it("executes step with variable substitution, defaults, and explicit apiKey", async () => {
      const handler = new AiStepHandler();
      mockedAxios.post.mockResolvedValueOnce({
        data: { choices: [{ message: { content: "  Summary result  " } }] },
      });

      const sub = (input?: string) => (input || "").replace("{{topic}}", "privacy");
      const output = await handler.executeAiTrustedRouter(
        {
          id: "step-1",
          type: "aiTrustedRouter",
          description: "Summarize",
          model: "",
          prompt: "Explain {{topic}}",
          systemPrompt: "Be concise.",
          apiKey: "sk-tr-direct",
        },
        sub
      );

      expect(output).toBe("Summary result");
      expect(mockedAxios.post).toHaveBeenCalledWith(
        "https://api.trustedrouter.com/v1/chat/completions",
        {
          model: "trustedrouter/auto",
          messages: [
            { role: "system", content: "Be concise." },
            { role: "user", content: "Explain privacy" },
          ],
          temperature: 0,
          max_tokens: 256,
          n: 1,
          stream: false,
        },
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer sk-tr-direct",
            "HTTP-Referer": "https://loopi.dyan.live",
            "X-Title": "Loopi",
          }),
          timeout: 20000,
        })
      );
    });

    it("falls back to TRUSTEDROUTER_API_KEY env var when no key or credential is set", async () => {
      process.env.TRUSTEDROUTER_API_KEY = "sk-tr-from-env";
      const handler = new AiStepHandler();
      mockedAxios.post.mockResolvedValueOnce({
        data: { choices: [{ message: { content: "OK" } }] },
      });

      const output = await handler.executeAiTrustedRouter(
        {
          id: "step-2",
          type: "aiTrustedRouter",
          description: "Env auth",
          model: "trustedrouter/fast",
          prompt: "Ping",
          topP: 0.9,
        },
        (s) => s || ""
      );

      expect(output).toBe("OK");
      expect(mockedAxios.post).toHaveBeenCalledWith(
        "https://api.trustedrouter.com/v1/chat/completions",
        expect.objectContaining({
          model: "trustedrouter/fast",
          top_p: 0.9,
        }),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer sk-tr-from-env",
          }),
        })
      );
    });

    it("throws clear errors on missing prompt or missing API key", async () => {
      const handler = new AiStepHandler();

      await expect(
        handler.executeAiTrustedRouter(
          {
            id: "step-3",
            type: "aiTrustedRouter",
            description: "Empty prompt",
            model: "trustedrouter/auto",
            prompt: "   ",
            apiKey: "sk-tr-123",
          },
          (s) => s || ""
        )
      ).rejects.toThrow("TrustedRouter step requires a prompt");

      await expect(
        handler.executeAiTrustedRouter(
          {
            id: "step-4",
            type: "aiTrustedRouter",
            description: "No key",
            model: "trustedrouter/auto",
            prompt: "Hello",
          },
          (s) => s || ""
        )
      ).rejects.toThrow("API key is required for TrustedRouter");
    });
  });

  describe("WorkflowGenerator", () => {
    it("accepts aiTrustedRouter nodes during workflow validation", () => {
      const generator = new WorkflowGenerator();
      const raw = JSON.stringify({
        name: "TR Flow",
        description: "Uses TrustedRouter",
        nodes: [
          {
            id: "1",
            type: "automationStep",
            data: {
              step: {
                id: "1",
                type: "aiTrustedRouter",
                model: "trustedrouter/zdr",
                prompt: "Summarize",
                storeKey: "summary",
              },
            },
            position: { x: 100, y: 100 },
          },
        ],
        edges: [],
      });

      const result = generator.parseAndValidate(raw);
      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].data.step.type).toBe("aiTrustedRouter");
    });

    it("generates workflows via trustedrouter provider", async () => {
      const generator = new WorkflowGenerator();
      const mockWorkflowJson = JSON.stringify({
        name: "Generated TR Flow",
        description: "Test",
        nodes: [
          {
            id: "1",
            type: "automationStep",
            data: {
              step: { id: "1", type: "navigate", value: "https://example.com" },
            },
            position: { x: 100, y: 100 },
          },
        ],
        edges: [],
      });

      mockedAxios.post.mockResolvedValueOnce({
        data: { choices: [{ message: { content: mockWorkflowJson } }] },
      });

      const generated = await generator.generate({
        prompt: "Open example.com",
        provider: "trustedrouter",
        apiKey: "sk-tr-gen",
      });

      expect(generated.name).toBe("Generated TR Flow");
      expect(mockedAxios.post).toHaveBeenCalledWith(
        "https://api.trustedrouter.com/v1/chat/completions",
        expect.objectContaining({ model: "trustedrouter/auto" }),
        expect.objectContaining({
          headers: expect.objectContaining({ Authorization: "Bearer sk-tr-gen" }),
        })
      );
    });
  });

  describe("validateModelForAgents", () => {
    it("accepts TrustedRouter routing presets and upstream models", () => {
      for (const model of [
        "trustedrouter/auto",
        "trustedrouter/zdr",
        "trustedrouter/e2e",
        "trustedrouter/fast",
        "trustedrouter/cheap",
        "trustedrouter/free",
        "anthropic/claude-sonnet-4.6",
      ]) {
        expect(validateModelForAgents("trustedrouter", model)).toEqual({ valid: true });
      }
    });
  });
});
