import assert from 'node:assert/strict';
import test from 'node:test';
import { createCatalogRepository } from '../catalog.repository.mjs';
import { createRecommendationService } from '../recommendation.service.mjs';
import { loadModel } from '../server.mjs';
import { aiCapabilities, readAiConfiguration } from './configuration.mjs';
import { createOmniRouteProvider } from './omniroute-provider.mjs';
import { createAiRecommendations } from './recommendations.mjs';

const configuration = readAiConfiguration({
  SHOPSENSE_AI_PROVIDER: 'omniroute',
});
const context = {
  query: 'quiet headphones',
  products: Array.from({ length: 20 }, (_, index) => ({
    id: `item-${index}`,
    attributes: ['Source'],
    matchTags: [],
  })),
  resultLimit: 6,
  currency: 'USD',
};
const selection = {
  minimumPriceCents: null,
  maximumPriceCents: null,
  recommendations: [],
};

function completion(content, finishReason = 'stop') {
  return new Response(
    JSON.stringify({
      choices: [{ finish_reason: finishReason, message: { content } }],
    }),
  );
}

test('OmniRoute needs no Google key and defaults to the free local model', () => {
  assert.deepEqual(aiCapabilities(configuration), {
    available: true,
    provider: 'omniroute',
  });
  assert.equal(configuration.omniRouteBaseUrl, 'http://127.0.0.1:20128');
  assert.equal(configuration.omniRouteModel, 'ollama-local/qwen2.5:3b');
});

test('OmniRoute must stay on this machine', () => {
  for (const url of [
    'http://example.com',
    'https://localhost:20128',
    'http://127.0.0.1:20128/v1',
    'http://user:pass@localhost:20128',
  ]) {
    assert.throws(() => readAiConfiguration({ OMNIROUTE_BASE_URL: url }));
  }
});

test('OmniRoute receives a bounded, schema-controlled chat request', async () => {
  const provider = createOmniRouteProvider({
    configuration,
    fetchImpl: async (url, options) => {
      assert.equal(url, 'http://127.0.0.1:20128/v1/chat/completions');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Authorization, undefined);
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'ollama-local/qwen2.5:3b');
      assert.equal(body.stream, false);
      assert.equal(body.temperature, 0);
      assert.equal(body.max_tokens, 1024);
      assert.equal(body.response_format.type, 'json_schema');
      assert.ok(
        body.response_format.json_schema.schema.required.includes(
          'recommendations',
        ),
      );
      assert.equal(body.messages[0].role, 'system');
      assert.ok(body.messages[1].content.includes('item-11'));
      assert.ok(!body.messages[1].content.includes('item-12'));
      return completion(JSON.stringify(selection));
    },
  });
  assert.deepEqual(await provider.select(context), selection);
});

test('an OmniRoute key is sent only when configured', async () => {
  const provider = createOmniRouteProvider({
    configuration: { ...configuration, omniRouteApiKey: 'local-test-key' },
    fetchImpl: async (_url, options) => {
      assert.equal(options.headers.Authorization, 'Bearer local-test-key');
      return completion(JSON.stringify(selection));
    },
  });
  await provider.select(context);
});

test('OmniRoute failures map to safe reasons', async () => {
  for (const [response, reason] of [
    [() => new Response('private', { status: 429 }), 'quota'],
    [() => new Response('private', { status: 502 }), 'provider_error'],
    [() => new Response('{}'), 'invalid_response'],
    [() => completion('{'), 'invalid_response'],
    [() => completion('{"unexpected":true}'), 'invalid_response'],
    [() => completion(JSON.stringify(selection), 'length'), 'invalid_response'],
    [
      () => {
        throw new DOMException('private', 'TimeoutError');
      },
      'timeout',
    ],
    [
      () => {
        throw new Error('private connection details');
      },
      'provider_error',
    ],
  ]) {
    const provider = createOmniRouteProvider({
      configuration,
      fetchImpl: async () => response(),
    });
    await assert.rejects(provider.select(context), { reason });
  }
});

test('search routed through OmniRoute is attributed to OmniRoute', async (t) => {
  const model = loadModel();
  const repository = createCatalogRepository({
    model,
    databasePath: ':memory:',
  });
  t.after(() => repository.close());
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, 'http://127.0.0.1:20128/v1/chat/completions');
    return completion(
      JSON.stringify({
        ...selection,
        recommendations: [
          { productId: 'studio-headphones', evidenceIndexes: [0] },
        ],
      }),
    );
  });
  const service = createAiRecommendations({
    repository,
    model,
    local: createRecommendationService({ repository, model }),
    configuration,
  });
  const result = await service.recommend('quiet headphones', { useAi: true });
  assert.deepEqual(result.assistance, {
    status: 'assisted',
    provider: 'omniroute',
  });
});
