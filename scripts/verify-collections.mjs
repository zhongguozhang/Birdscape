import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readCollections } from './collections.mjs';

const basePath = resolve('data/collections/base.json');
const collected = readCollections();
const baselineIds = collected.manifests[0].species;
assert.equal(baselineIds.length, 12);
assert.equal(collected.birds.filter((bird) => baselineIds.includes(bird.id)).flatMap((bird) => bird.syllables).length, 44);
assert.equal(collected.exhibits.filter((bird) => baselineIds.includes(bird.id)).length, 10);
assert.equal(collected.exhibits.filter((exhibit) => exhibit.id === exhibit.synthesisId).length, collected.exhibits.length);

// An isolated fixture exercises the installer without making test birds available to the app.
const directory = mkdtempSync(join(tmpdir(), 'birdscape-collection-test-'));
try {
  const entry = join(directory, 'test-pack');
  mkdirSync(entry);
  const id = 'test_species';
  const scientific = 'Test species';
  const english = 'Test bird';
  const chinese = '测试鸟';
  const source = 'https://example.org/fixture';
  const manifest = { id: 'test-pack', schema: 1, parameterFormat: 'lyrebird-inventory-v1', version: '1.0.0', status: 'released',
    license: 'CC-BY-SA-4.0', attribution: 'Synthetic test fixture', source, species: [id], files: {}, images: {} };
  const writeAsset = (path, data) => {
    const bytes = Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data));
    writeFileSync(join(entry, path), bytes);
    return { path, sha256: createHash('sha256').update(bytes).digest('hex') };
  };
  const writeManifest = () => writeFileSync(join(entry, 'manifest.json'), JSON.stringify(manifest));
  const { id: _, ...authored } = collected.birds[0];
  const from = authored.syllables[0].id;
  const to = authored.syllables[1].id;
  const grammar = { start: [from], transitions: { [from]: { [to]: 1 }, [to]: { end: 1 } }, gaps: { [`${from}>${to}`]: 0.12 } };
  const bird = { ...authored, id, scientific, common: english, grammar };
  const plate = { ...collected.exhibits[0], id, synthesisId: id, scientific, english, chinese };
  const name = { id, scientific, english, chinese, version: 'test', source };
  const quality = { [id]: { approved: true, evidence: writeAsset('test-review.json', { draft: 'Synthetic test fixture' }) } };
  const recordings = [{ scientific, source, recordist: 'Test', rightsHolder: 'Test', sha256: '1'.repeat(64), license: manifest.license }];
  for (const [key, value] of Object.entries({ inventory: { species: [bird] }, names: { entries: [name] }, calibration: { [id]: 1 },
    exhibits: [plate], credits: { recordings, quality }, forest: { test_region: { night: [id] } } })) {
    manifest.files[key] = writeAsset(`${key}.json`, value);
  }
  manifest.images[id] = writeAsset('test.webp', readFileSync('static' + collected.exhibits[0].plate.file));
  writeManifest();
  const pack = readCollections(basePath, directory);
  assert.equal(pack.birds.length, 13);
  assert.equal(pack.exhibits.length, 11);
  assert.deepEqual(pack.regions.test_region.night, [id]);
  assert.match(pack.exhibits.at(-1).plate.file, /^\/collection-assets\/test-pack-test_species-[a-f0-9]{12}\.webp$/);
  assert.equal(pack.copies.length, 1);
  assert.deepEqual(pack.birds.at(-1).grammar, grammar);
  manifest.files.credits = writeAsset('credits.json', { recordings: [], quality });
  writeManifest();
  assert.throws(() => readCollections(basePath, directory), /Missing recording attribution/);
  manifest.files.credits = writeAsset('credits.json', { recordings, quality: {} });
  writeManifest();
  assert.throws(() => readCollections(basePath, directory), /Missing release review/);
  manifest.files.inventory = writeAsset('inventory.json', { species: [{ ...bird, scientific: ` ${authored.scientific} ` }] });
  writeManifest();
  assert.throws(() => readCollections(basePath, directory), /Duplicate bird/);
  writeFileSync(join(entry, 'inventory.json'), '{}');
  assert.throws(() => readCollections(basePath, directory), /SHA-256 mismatch/);
  manifest.files.inventory.path = basePath;
  writeManifest();
  assert.throws(() => readCollections(basePath, directory), /Asset outside collection/);
  manifest.status = 'trial';
  writeManifest();
  assert.throws(() => readCollections(basePath, directory));
  console.log(`Offline catalog: ${collected.birds.length} entries, ${collected.exhibits.length} exhibits. Installation and rejection fixtures passed.`);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
