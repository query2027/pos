import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { setBindings } from "../../server/core/env.ts";
import { aiConfigured, CLOUDFLARE_DEFAULT_MODEL, DEFAULT_VISION_MODEL, defaultModel, reasoningField, resolveEndpoint } from "../../server/core/ai.ts";

const NONE = {
  AI_BASE_URL: "",
  AI_API_KEY: "",
  CF_ACCOUNT_ID: "",
  CF_AI_GATEWAY: "",
  CF_AI_GATEWAY_TOKEN: "",
  AI_REASONING: "",
  AI: "",
};
const use = (values: Record<string, string>) => setBindings({ ...NONE, ...values });

afterEach(() => setBindings({}));

test("nothing configured: no endpoint and AI stays off", () => {
  use({});
  assert.equal(resolveEndpoint(), null);
  assert.equal(aiConfigured(), false);
});

test("Cloudflare AI Gateway with a provider key and a gateway token", () => {
  use({
    CF_ACCOUNT_ID: "acc123",
    CF_AI_GATEWAY: "pos",
    AI_API_KEY: "provider-key",
    CF_AI_GATEWAY_TOKEN: "gw-token",
  });
  const ep = resolveEndpoint();
  assert.ok(ep);
  assert.equal(ep.gateway, "cloudflare");
  assert.equal(ep.url, "https://gateway.ai.cloudflare.com/v1/acc123/pos/compat/chat/completions");
  assert.equal(ep.headers.authorization, "Bearer provider-key");
  assert.equal(ep.headers["cf-aig-authorization"], "Bearer gw-token");
  assert.equal(defaultModel(), CLOUDFLARE_DEFAULT_MODEL);
  assert.deepEqual(reasoningField(ep.gateway), { reasoning_effort: "none" });
});

test("Cloudflare AI Gateway with stored keys (BYOK) needs only the gateway token", () => {
  use({ CF_ACCOUNT_ID: "acc", CF_AI_GATEWAY: "pos", CF_AI_GATEWAY_TOKEN: "t" });
  const ep = resolveEndpoint();
  assert.equal(ep?.gateway, "cloudflare");
  assert.equal(ep?.headers.authorization, undefined);
});

test("Cloudflare AI Gateway without any key is not configured", () => {
  use({ CF_ACCOUNT_ID: "acc", CF_AI_GATEWAY: "pos" });
  assert.equal(resolveEndpoint(), null);
});

test("AI_BASE_URL wins and only sends the reasoning switch when asked", () => {
  use({
    AI_BASE_URL: "https://api.example.com/v1/",
    AI_API_KEY: "k",
    CF_ACCOUNT_ID: "acc",
    CF_AI_GATEWAY: "pos",
  });
  const ep = resolveEndpoint();
  assert.equal(ep?.gateway, "custom");
  assert.equal(ep?.url, "https://api.example.com/v1/chat/completions");
  assert.deepEqual(reasoningField(ep?.gateway), {});
  use({ AI_BASE_URL: "https://api.example.com/v1", AI_API_KEY: "k", AI_REASONING: "off" });
  assert.deepEqual(reasoningField("custom"), { reasoning: { enabled: false } });
});

test("a custom endpoint uses the default model name", () => {
  use({ AI_BASE_URL: "https://api.example.com/v1", AI_API_KEY: "k" });
  assert.equal(defaultModel(), DEFAULT_VISION_MODEL);
});

test("an AI key alone, without an endpoint, is not configured", () => {
  use({ AI_API_KEY: "k" });
  assert.equal(resolveEndpoint(), null);
});

test("AI=off switches every feature off even with a key", () => {
  use({ CF_ACCOUNT_ID: "acc", CF_AI_GATEWAY: "pos", AI_API_KEY: "k", AI: "off" });
  assert.equal(aiConfigured(), false);
});
