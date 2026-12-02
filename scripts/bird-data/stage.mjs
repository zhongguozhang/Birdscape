import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readCollections } from '../collections.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = resolve(root, process.env.BIRDSCAPE_DATA_OUTPUT ?? 'artifacts/v032');
const source = resolve(root, process.env.BIRDSCAPE_DATA_SOURCE ?? output);
const personal = process.argv.includes('--personal');
const hybrid = process.argv.includes('--hybrid');
assert.ok(!hybrid || personal, 'Use --personal --hybrid for the isolated recording collection');
const options = personal ? { personalDirectory: join(source, 'personal-packs') } : { previewDirectory: join(source, 'private-packs') };
if (hybrid) options.sampleManifest = join(source, 'samples/manifest.json');
const preview = readCollections(undefined, undefined, options);
assert.ok(personal || preview.birds.length > readCollections().birds.length, 'No validated experimental pack');
mkdirSync(output, { recursive: true });
const label = hybrid ? 'hybrid-app' : personal ? 'personal-app' : 'preview-app';
const stage = mkdtempSync(join(output, `${label}-`));
for (const name of ['desktop', 'data', 'scripts', 'src', 'static', 'vendor', 'package.json',
  'tsconfig.json', 'vite.config.ts', 'svelte.config.js']) {
  cpSync(join(root, name), join(stage, name), { recursive: true, filter: (path) =>
    !path.endsWith('/catalog.generated.json') && !path.includes('/collection-assets') });
}
symlinkSync(join(root, 'node_modules'), join(stage, 'node_modules'));
if (hybrid) {
  const packagePath = join(stage, 'package.json');
  const metadata = JSON.parse(readFileSync(packagePath, 'utf8'));
  metadata.version = process.env.BIRDSCAPE_LOCAL_VERSION ?? JSON.parse(readFileSync(options.sampleManifest, 'utf8')).version;
  assert.match(metadata.version, /^\d+\.\d+\.\d+(?:\.\d+)?$/);
  writeFileSync(packagePath, JSON.stringify(metadata, null, 2) + '\n');
}
const generator = await import(pathToFileURL(join(stage, 'scripts/collections.mjs')));
generator.buildCollections(options);
const env = { ...process.env };
delete env.XC_API_KEY;
delete env.BIRDSCAPE_XC_KEY_FILE;
execFileSync(process.execPath, [join(stage, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: stage, env, stdio: 'inherit' });
const receipt = join(output, `${label}.${process.pid}.json`);
writeFileSync(receipt, JSON.stringify({ stage }) + '\n');
renameSync(receipt, join(output, `${label}.json`));
console.log(`Offline Electron build at ${stage}`);
