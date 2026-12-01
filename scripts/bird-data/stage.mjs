import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readCollections } from '../collections.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = resolve(root, process.env.BIRDSCAPE_DATA_OUTPUT ?? 'artifacts/v032');
const personal = process.argv.includes('--personal');
const options = personal ? { personalDirectory: join(output, 'personal-packs') } : { previewDirectory: join(output, 'private-packs') };
const preview = readCollections(undefined, undefined, options);
assert.ok(personal || preview.birds.length > readCollections().birds.length, 'No validated experimental pack');
mkdirSync(output, { recursive: true });
const stage = mkdtempSync(join(output, personal ? 'personal-app-' : 'private-app-'));
for (const name of ['desktop', 'data', 'scripts', 'src', 'static', 'vendor', 'package.json',
  'tsconfig.json', 'vite.config.ts', 'svelte.config.js']) {
  cpSync(join(root, name), join(stage, name), { recursive: true, filter: (path) =>
    !path.endsWith('/catalog.generated.json') && !path.includes('/collection-assets') });
}
symlinkSync(join(root, 'node_modules'), join(stage, 'node_modules'));
const generator = await import(pathToFileURL(join(stage, 'scripts/collections.mjs')));
generator.buildCollections(options);
const env = { ...process.env };
delete env.XC_API_KEY;
delete env.BIRDSCAPE_XC_KEY_FILE;
execFileSync(process.execPath, [join(stage, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: stage, env, stdio: 'inherit' });
const label = personal ? 'personal-app' : 'preview-app';
const receipt = join(output, `${label}.${process.pid}.json`);
writeFileSync(receipt, JSON.stringify({ stage }) + '\n');
renameSync(receipt, join(output, `${label}.json`));
console.log(`Offline Electron build at ${stage}`);
