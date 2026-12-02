import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCollections } from '../collections.mjs';
import { rms, writeWav } from '../../vendor/lyrebird/app/scripts/lib/worklet-host.mjs';
import { naturalSample } from './natural-sample.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const planPath = resolve(process.argv[2] ?? 'artifacts/v035/curation.json');
const base = dirname(planPath);
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const encode = (value) => Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value, null, 2) + '\n');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const plan = read(planPath);
const tablePath = join(base, 'calibration/syrinx-calibration.json');
const table = readFileSync(tablePath);
const prior = read(join(root, 'data/pilots/personal-review-v034.json'));
const supplements = read(join(root, 'data/pilots/batch-source-review-v035.json'));
const sources = read(join(base, 'source-audio.json'));
const ratings = process.argv[3] && read(resolve(process.argv[3]));
if (ratings) {
  assert.equal(ratings.version, '0.3.5');
  assert.ok(Number.isFinite(Date.parse(ratings.reviewedAt)), 'Expected a dated hearing export');
}

function gainFor(signal) {
  const frames = [];
  for (let begin = 0; begin < signal.length; begin += 960) frames.push(rms(signal, begin, Math.min(begin + 960, signal.length)));
  const threshold = Math.max(0.000316, Math.max(...frames) / 10);
  const active = frames.filter((level) => level > threshold);
  assert.ok(active.length);
  const level = Math.sqrt(active.reduce((power, frame) => power + frame ** 2, 0) / active.length);
  return { activeRms: level, gain: Math.max(0.5, Math.min(2.8, 0.06 / level)) };
}

async function curate(recipe) {
  const { id, region } = recipe;
  const fit = resolve(base, recipe.fit);
  const profile = recipe.profile;
  const fitInventory = readFileSync(join(fit, 'fit.json'));
  const [fitted] = JSON.parse(fitInventory).species;
  const selected = read(join(fit, 'selection.json'));
  const typing = readFileSync(join(fit, 'store/typing.json'));
  const typed = JSON.parse(typing).entries;
  const observations = readFileSync(join(fit, 'store/syllables.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  const sourceRows = read(join(fit, 'source.json'));
  const files = sourceRows.recordings.map((entry) => {
    const row = sources.find((source) => source.id === entry.id && source.state === 'AVAILABLE');
    assert.ok(row && row.scientific === fitted.scientific && row.sha256 === entry.sha256 && row.license === entry.license);
    const archived = prior[id].recordings.some((record) => record.archive_id === row.archive_id && record.original_review === 'MATCH' &&
      record.uri === row.source && record.licence === row.licence && record.recordist === row.recordist);
    const reviewed = supplements.some((record) => ['id', 'scientific', 'sha256', 'recordist', 'source', 'license', 'licence']
      .every((key) => record[key] === row[key]));
    assert.ok(archived || reviewed, `Missing individually reviewed recording: ${row.id}`);
    assert.equal(sha(readFileSync(join(base, 'source-audio', row.file))), row.sha256);
    return row;
  });
  assert.ok(files.length && files.every(({ licence }) => licence === files[0].licence));
  assert.equal(fitted.id, id);
  const { species, licence: plateLicense, licenceSource: licenseSource, ...plate } = profile.plate;
  assert.equal(species, fitted.scientific);
  const image = readFileSync(resolve(root, recipe.image));
  assert.equal(sha(image), plate.sha256);
  const syllables = fitted.syllables.filter(({ id }) => recipe.phrases.some((phrase) => phrase.sequence.includes(id)));
  assert.ok(syllables.every(({ id }) => selected.notes[id].reasons.length === 0));
  const syllableEvidence = Object.fromEntries(syllables.map(({ id }) => [id, { fitId: id,
    recordings: [...new Set(typed.filter(({ typeId }) => typeId === id).map(({ recordingId }) => recordingId))] }]));
  const phraseEvidence = {};
  const songs = recipe.phrases.map(({ sequence, peaks, orders, recording }, i) => {
    assert.ok(selected.phrases.some((phrase) => JSON.stringify(phrase) === JSON.stringify({ recording, peaks, orders, sequence })));
    assert.equal(orders.length, sequence.length);
    for (const [index, order] of orders.entries()) {
      const observation = observations.find((entry) => entry.recording_id === recording && entry.order === order);
      assert.ok(observation?.species_id === fitted.id && observation.start === peaks[index] && !observation.clipped);
      assert.ok(typed.some((entry) => entry.recordingId === recording && entry.order === order && entry.typeId === sequence[index]));
    }
    const id = `observed_${i + 1}`;
    phraseEvidence[id] = { peaks, orders, recording };
    return { id, sequence, gaps: peaks.slice(1).map((peak, n) => Math.round((peak - peaks[n] -
      syllables.find(({ id }) => id === sequence[n]).dur) * 1000) / 1000) };
  });
  const bird = { id, scientific: fitted.scientific, common: profile.english, bank: 'learned',
    summary: 'Selected notes and contiguous measured phrases from individually credited field recordings.', syllables, songs };
  const inventory = encode({ species: [bird] });
  const inventoryHash = sha(inventory);
  const vote = ratings?.hearing?.[id];
  const approved = vote?.inventoryHash === inventoryHash && ['natural', 'accepted'].includes(vote.result) && recipe.readyForHearing;
  const out = join(base, 'curated', id);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'inventory.json'), inventory);
  const sample = await naturalSample(bird, JSON.parse(table), 60);
  const { signal, ...continuous } = sample;
  assert.ok(new Set(continuous.phrases.map(({ id }) => id)).size >= Math.min(2, songs.length));
  const calibration = gainFor(signal);
  assert.ok(continuous.peak * calibration.gain < 1);
  writeWav(join(out, 'continuous.wav'), signal.map((value) => value * calibration.gain));
  const quality = { inventoryHash, continuous, calibration, priorVerdictRetained: true, sourceComparison: recipe.comparison ?? null,
    notes: selected.notes, retained: syllables.map(({ id }) => id), exclusions: recipe.exclusions ?? [] };
  writeFileSync(join(out, 'quality.json'), encode(quality));
  const pending = mkdtempSync(join(base, '.curated-'));
  const staged = join(pending, id);
  mkdirSync(staged);
  const put = (name, payload) => {
    const bytes = encode(payload);
    const sha256 = sha(bytes);
    const path = `${sha256.slice(0, 16)}-${name}`;
    writeFileSync(join(staged, path), bytes);
    return { path, sha256 };
  };
  try {
    const recordings = files.map(({ id, source, licence, sha256 }) => ({ id, source, license: licence, sha256 }));
    const evidence = put('local-rights.json', { scope: 'Noncommercial local playback of this directly licensed adaptation',
      recordings: files, calibration: `https://github.com/sha5b/Lyrebird/tree/${plan.upstream}`, publicDistribution: 'pending' });
    const review = { evidence: put('quality.json', quality), privatePreview: !approved, personalApproved: approved };
    if (approved) {
      const hearing = { ...vote, reviewedAt: ratings.reviewedAt, reviewedBy: 'Birdscape user' };
      review.product = { standard: 'birdscape-personal-v1', continuous: true, hearing: { ...hearing, evidence: put('hearing.json', hearing) } };
    }
    const exhibit = { id, synthesisId: id, scientific: fitted.scientific, english: profile.english, chinese: profile.chinese,
      historical: profile.historical, order: profile.order, family: profile.family, range: profile.range, habitat: profile.habitat,
      sources: profile.sources, plate: { ...plate, license: plateLicense, licenseSource } };
    const pack = { schema: 1, parameterFormat: 'lyrebird-inventory-v1', id: `batch-${id}`, species: [id], version: '0.1.0',
      status: approved ? 'personal' : 'private-preview', sourceKind: 'birdscape-curated', source: recordings[0].source,
      license: recordings[0].license, attribution: files.map((row) => `${row.recordist} · ${row.archive_id} · ${row.licence}`).join(', '),
      files: {
        inventory: put('inventory.json', inventory), fitInventory: put('fit.json', fitInventory), fitTyping: put('typing.json', typing),
        provenance: put('provenance.json', { upstream: plan.upstream, scientific: fitted.scientific, recordings, grammar: 'omitted',
          fitLog: put('fit.log', readFileSync(join(fit, 'fit.log'))), syllables: syllableEvidence, phrases: phraseEvidence }),
        credits: put('credits.json', { recordings: recordings.map((row, i) => ({ ...row, scientific: fitted.scientific,
          recordist: files[i].recordist, rightsHolder: files[i].rightsHolder, originalSource: row.source, originalSourceVerified: true })),
          quality: { [id]: review }, rights: { [id]: { privatePreview: 'approved', personalUse: 'approved',
            publicDistribution: 'pending', reviewedBy: 'Birdscape source review', reviewedAt: plan.reviewedAt, evidence } } }),
        syrinxCalibration: put('syrinx-calibration.json', table), calibration: put('calibration.json', { [id]: calibration.gain }),
        names: put('names.json', { entries: [{ id, scientific: fitted.scientific, chinese: profile.chinese, english: profile.english,
          source: profile.taxonomy, version: profile.taxonomyVersion }] }),
        exhibits: put('exhibits.json', [exhibit]),
        forest: put('forest.json', { [region]: { day: [id], afternoon: [id], valley: recipe.valley ? [id] : [] } })
      }, images: { [id]: put(`plate${extname(recipe.image)}`, image) } };
    const manifest = join(staged, 'manifest.json');
    writeFileSync(manifest, encode(pack));
    assert.ok(readCollections(undefined, undefined, approved ? { personalDirectory: pending } : { previewManifest: manifest }).birds.some((bird) => bird.id === id));
    const destination = join(base, approved ? 'personal-packs' : 'private-packs', id);
    mkdirSync(destination, { recursive: true });
    cpSync(staged, destination, { recursive: true, filter: (path) => !path.endsWith('/manifest.json') });
    renameSync(manifest, join(destination, 'manifest.json'));
    return { id, status: pack.status, readyForHearing: recipe.readyForHearing, inventoryHash, title: [profile.chinese, profile.english],
      recordings, peaks: continuous.peak, phrases: continuous.phrases.length, images: recipe.image };
  } finally {
    rmSync(pending, { recursive: true, force: true });
  }
}

const report = [];
for (const recipe of plan.birds) report.push(await curate(recipe));
writeFileSync(join(base, 'curated.json'), encode(report));
console.log(JSON.stringify(report));
