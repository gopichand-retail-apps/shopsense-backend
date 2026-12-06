import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('the direct entry ignores a sibling private env file', (t) => {
  const fixture = mkdtempSync(join(tmpdir(), 'shopsense-entry-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  mkdirSync(join(fixture, 'src', 'catalog'), { recursive: true });
  mkdirSync(join(fixture, 'src', 'observability'));
  copyFileSync(
    new URL('./main.mjs', import.meta.url),
    join(fixture, 'src', 'main.mjs'),
  );
  writeFileSync(
    join(fixture, '.env.local'),
    'SHOPSENSE_ENTRY_SENTINEL=private-file\n',
  );
  writeFileSync(
    join(fixture, 'src', 'catalog', 'sample-catalog.mjs'),
    'export const loadSampleCatalog = () => [];',
  );
  writeFileSync(
    join(fixture, 'src', 'observability', 'logging.mjs'),
    'export const writeLog = () => {};',
  );
  writeFileSync(
    join(fixture, 'src', 'catalog', 'storage-profile.mjs'),
    'export const readStorageProfile = () => ({ storage: "sqlite" }); export const openPostgresRepository = () => {};',
  );
  writeFileSync(
    join(fixture, 'src', 'server.mjs'),
    `export const createApiServer = () => ({ server: { listen() {
      console.log(JSON.stringify([process.env.SHOPSENSE_ENTRY_SENTINEL, process.env.SHOPSENSE_ENTRY_EXPLICIT]));
    } } });`,
  );
  const env = { ...process.env, SHOPSENSE_ENTRY_EXPLICIT: 'process-value' };
  delete env.SHOPSENSE_ENTRY_SENTINEL;
  const child = spawnSync(process.execPath, ['src/main.mjs'], {
    cwd: fixture,
    env,
    encoding: 'utf8',
  });
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), [null, 'process-value']);
});

test('npm start explicitly opts in to the private env file', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  assert.match(
    manifest.scripts.start,
    /\bnode --env-file-if-exists=\.env\.local src\/main\.mjs\b/,
  );
});
