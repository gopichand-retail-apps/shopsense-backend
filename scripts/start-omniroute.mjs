// Runs the API with AI search routed through the local OmniRoute gateway.
// It deliberately ignores .env.local, so no Google key or hosted database is used.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

Object.assign(process.env, {
  SHOPSENSE_AI_PROVIDER: 'omniroute',
  SHOPSENSE_AI_FALLBACK_PROVIDER: 'none',
  SHOPSENSE_STORAGE: 'sqlite',
  GEMINI_API_KEY: '',
  DATABASE_URL: '',
  SHOPSENSE_DATABASE_CA_FILE: '',
  SHOPSENSE_ORGANIZATION_ID: '',
});

const localDirectory = new URL('../.local/', import.meta.url);
mkdirSync(localDirectory, { recursive: true });
process.env.SHOPSENSE_DB_PATH ||= fileURLToPath(
  new URL('shopsense-omniroute.sqlite', localDirectory),
);

await import('../src/main.mjs');
