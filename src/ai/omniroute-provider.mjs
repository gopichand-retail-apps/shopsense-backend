import {
  buildRequest,
  ProviderError,
  readBoundedJson,
  selectionSchema,
} from './gemini-provider.mjs';
import { providerCandidates } from './grounding.mjs';

// OmniRoute is an OpenAI-compatible gateway on this machine. It decides which
// upstream model answers; this adapter only bounds the request and the reply.
export function createOmniRouteProvider({ configuration, fetchImpl = fetch }) {
  return {
    async select(context) {
      // The default upstream is a small local model, so keep the shortlist short.
      const request = buildRequest({
        ...context,
        products: providerCandidates('omniroute', context.products),
      });
      try {
        const response = await fetchImpl(
          `${configuration.omniRouteBaseUrl.replace(/\/$/, '')}/v1/chat/completions`,
          {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(configuration.omniRouteTimeoutMs),
            headers: headers(configuration.omniRouteApiKey),
            body: JSON.stringify(buildChatBody(configuration, request)),
          },
        );
        if (!response.ok) {
          await response.body?.cancel();
          throw new ProviderError(
            response.status === 429 ? 'quota' : 'provider_error',
          );
        }
        const payload = await readBoundedJson(response);
        const choice = payload?.choices?.[0];
        if (choice?.finish_reason !== 'stop')
          throw new ProviderError('invalid_response');
        return selectionSchema.parse(JSON.parse(choice.message?.content));
      } catch (error) {
        throw toProviderError(error);
      }
    },
  };
}

function toProviderError(error) {
  if (error instanceof ProviderError) return error;
  if (error?.name === 'TimeoutError') return new ProviderError('timeout');
  const invalid = error instanceof SyntaxError || error?.name === 'ZodError';
  return new ProviderError(invalid ? 'invalid_response' : 'provider_error');
}

function headers(apiKey) {
  return {
    'Content-Type': 'application/json',
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
  };
}

function buildChatBody(configuration, request) {
  return {
    model: configuration.omniRouteModel,
    stream: false,
    temperature: 0,
    max_tokens: 1024,
    messages: [
      { role: 'system', content: request.systemInstruction.parts[0].text },
      {
        role: 'user',
        content: request.contents[0].parts.map((part) => part.text).join('\n'),
      },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'product_selection',
        schema: request.generationConfig.responseJsonSchema,
      },
    },
  };
}
