import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCollections } from '../collections.mjs';
import { writeWav } from '../../vendor/lyrebird/app/scripts/lib/worklet-host.mjs';
import { naturalSample } from './natural-sample.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const base = resolve(root, process.env.BIRDSCAPE_DATA_OUTPUT ?? 'artifacts/v034');
const [fitPath, fitLogPath, hearingPath] = process.argv.slice(2);
assert.ok(fitPath && fitLogPath, 'Pass the archived V0.3.1 dove fit JSON and fit log');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const encode = (value) => Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value, null, 2) + '\n');
const fit = read(fitPath);
const log = readFileSync(fitLogPath);
const typing = readFileSync(join(dirname(fitPath), 'fit/typing.json'));
assert.equal(sha(readFileSync(fitPath)), '074ab263c7930c5d766831c21df1c7f905bb4b7a1fde3e3e670efb351027ee5e');
assert.equal(sha(log), '88981f6d73ac7963e5f0e05f07c20af7c6bfbc2ef938dd1367dc3c714c23f5a0');
assert.equal(sha(typing), '07f2b6d4afb7725af8c99a59b7e87c883a450806759850da7aad1ba36ab6848c');
const [fitted] = fit.species;
const id = 'spilopelia_chinensis';
assert.equal(fitted.id, id);
const source = read(join(root, 'data/pilots/eurasian-gardens-followup-sources-v031.json'))
  .recordings.find(({ id }) => id === 'xc497557');
const original = join(root, 'artifacts/v031/spotted-dove/originals', source.file);
assert.equal(sha(readFileSync(original)), source.sha256);
const priorPath = join(root, 'artifacts/v033/private-packs', id);
const prior = read(join(priorPath, 'manifest.json'));
const priorAsset = ({ path, sha256 }) => {
  const bytes = readFileSync(join(priorPath, path));
  assert.equal(sha(bytes), sha256);
  return bytes;
};
const table = priorAsset(prior.files.syrinxCalibration);
const calibration = JSON.parse(table);
const license = 'CC-BY-SA-4.0';
const recording = { id: source.id, source: source.source, sha256: source.sha256, license };
const sources = [{ ...recording, scientific: source.scientific, originalSource: source.source, originalSourceVerified: true,
  recordist: source.recordist, rightsHolder: source.rightsHolder }];

const timing = { cooMeasured: [56.88, 57.60, 58.38], cooBrisk: [61.24, 61.86, 62.58] };
const fitIds = { cooLow: 'L00', cooAccent: 'L01' };
const syllables = Object.entries(fitIds).map(([id, fitId]) => ({ ...fitted.syllables.find((note) => note.id === fitId), id }));
const sequence = ['cooAccent', 'cooLow', 'cooLow'];
const songs = Object.entries(timing).map(([id, peaks]) => ({ id, sequence,
  gaps: peaks.slice(1).map((peak, index) => Math.round((peak - peaks[index] -
    syllables.find(({ id }) => id === sequence[index]).dur) * 1000) / 1000) }));
const bird = { id, scientific: fitted.scientific, common: 'Spotted Dove', bank: 'learned',
  summary: 'Selected low coos fitted only to XC497557, with two locally annotated cadences.', syllables, songs };
const inventory = encode({ species: [bird] });
const inventoryHash = sha(inventory);
const evidenceDir = join(base, 'dove-curated');
mkdirSync(evidenceDir, { recursive: true });
writeFileSync(join(evidenceDir, 'inventory.json'), inventory);
writeFileSync(join(evidenceDir, 'recordings.json'), encode({ recordings: sources }));
const rendered = JSON.parse(execFileSync(process.execPath, [join(root, 'scripts/verify-pilot.mjs'), join(evidenceDir, 'inventory.json'),
  join(evidenceDir, 'recordings.json'), evidenceDir, join(priorPath, prior.files.syrinxCalibration.path)], { encoding: 'utf8' }).trim());
const sample = await naturalSample(bird, calibration, 60);
assert.equal(new Set(sample.phrases.map(({ id }) => id)).size, songs.length);
writeWav(join(evidenceDir, 'continuous.wav'), sample.signal);
const { signal: _signal, ...metrics } = sample;
const holdout = hearingPath ? read(join(evidenceDir, 'holdout.json')) : undefined;
if (holdout) {
  assert.equal(holdout.inventoryHash, inventoryHash);
  assert.equal(holdout.report.independentRecording, 'commons-spotted-dove-ianbu');
  assert.ok(holdout.report.independentNotes > 0 && Number.isFinite(holdout.report.holdoutCoverageMelCosine));
}
const quality = { standard: 'birdscape-personal-v1', subset: true, inventoryHash, rendered, continuous: metrics,
  independent: holdout?.report,
  reference: source.source, priorFit: 'Both fitted clusters from XC497557 only; legacy research verdict retained.',
  excluded: ['Original production shard, including approximately 2.1 kHz L01', 'The entire pooled grammar and its representative phrase',
    'The historical XC497557 fit grammar; timings were annotated anew from that single licensed recording'] };
writeFileSync(join(evidenceDir, 'quality.json'), encode(quality));

const review = hearingPath ? read(hearingPath) : undefined;
if (review) {
  assert.equal(review.inventoryHash, inventoryHash);
  assert.ok(['natural', 'accepted'].includes(review.result) && review.reviewedBy && Number.isFinite(Date.parse(review.reviewedAt)));
}
const pack = join(base, review ? 'personal-packs' : 'private-packs', id);
const pending = mkdtempSync(join(base, '.dove-pack-'));
const stage = join(pending, id);
mkdirSync(stage);
function put(path, payload) {
  const bytes = encode(payload);
  const sha256 = sha(bytes);
  const file = `${sha256.slice(0, 16)}-${path}`;
  writeFileSync(join(stage, file), bytes);
  return { path: file, sha256 };
}
const provenance = { upstream: prior.source.split('/').at(-1), scientific: source.scientific, recordings: [recording],
  fitLog: put('fit.log', log), grammar: 'omitted',
  syllables: Object.fromEntries(Object.entries(fitIds).map(([id, fitId]) => [id, { fitId, recordings: [source.id] }])),
  phrases: Object.fromEntries(Object.entries(timing).map(([id, peaks]) => [id, { peaks, recording: source.id }])) };
const rights = put('personal-rights.json', { reviewedAt: '2026-12-01', reviewedBy: 'Birdscape source review',
  recording, original: source.media, license: 'https://creativecommons.org/licenses/by-sa/4.0/legalcode.en',
  decision: 'XC497557 is a direct individually licensed source. The curated parameters remain CC BY-SA 4.0 with attribution.',
  scope: 'Noncommercial local playback in Birdscape. No approval for inclusion in a public Birdscape distribution.' });
const reviewInfo = { evidence: put('quality.json', quality), privatePreview: !review, personalApproved: Boolean(review) };
if (review) reviewInfo.product = { standard: 'birdscape-personal-v1', continuous: true,
  hearing: { ...review, evidence: put('hearing.json', review) } };
const credits = { recordings: sources, quality: { [id]: reviewInfo }, rights: { [id]: {
  privatePreview: 'approved', personalUse: 'approved', publicDistribution: 'pending', reviewedBy: 'Birdscape source review',
  reviewedAt: '2026-12-01', evidence: rights } } };
const exhibits = JSON.parse(priorAsset(prior.files.exhibits));
const [exhibit] = exhibits;
delete exhibit.voice;
const files = { inventory: put('inventory.json', inventory), fitInventory: put('fit.json', readFileSync(fitPath)), fitTyping: put('typing.json', typing),
  provenance: put('provenance.json', provenance), credits: put('credits.json', credits), syrinxCalibration: put('syrinx-calibration.json', table),
  names: put('names.json', priorAsset(prior.files.names)), calibration: put('calibration.json', { [id]: 1 }),
  exhibits: put('exhibits.json', exhibits), forest: put('forest.json', JSON.parse(priorAsset(prior.files.forest))) };
const images = { [id]: put('spilopelia_chinensis.png', priorAsset(prior.images[id])) };
const manifest = { schema: 1, parameterFormat: 'lyrebird-inventory-v1', id: 'curated-spotted-dove', status: review ? 'personal' : 'private-preview',
  sourceKind: 'birdscape-curated', version: '0.1.0', license, source: source.source, species: [id], files, images,
  attribution: 'Peter Russell, XC497557, CC BY-SA 4.0. Fitted tones and measured phrase timing adapted by Birdscape.' };
const manifestPath = join(stage, 'manifest.json');
writeFileSync(manifestPath, encode(manifest));
try {
  const options = review ? { personalDirectory: pending } : { previewManifest: manifestPath };
  assert.ok(readCollections(undefined, undefined, options).birds.some((bird) => bird.id === id));
  mkdirSync(pack, { recursive: true });
  for (const file of readdirSync(stage)) {
    if (file !== 'manifest.json') copyFileSync(join(stage, file), join(pack, file));
  }
  renameSync(manifestPath, join(pack, 'manifest.json'));
} finally {
  rmSync(pending, { recursive: true, force: true });
}
console.log(JSON.stringify({ pack, status: manifest.status, inventoryHash, peak: metrics.peak, phrases: metrics.phrases.length }));
