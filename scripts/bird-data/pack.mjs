import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCollections } from '../collections.mjs';
import { render, rms, SAMPLE_RATE, writeWav } from '../../vendor/lyrebird/app/scripts/lib/worklet-host.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = resolve(root, process.env.BIRDSCAPE_DATA_OUTPUT ?? 'artifacts/v032');
const pilot = join(root, 'experiments/bird-audio-expansion');
const oldArtifacts = join(root, 'artifacts/audio-expansion-pilot');
const read = (file) => JSON.parse(readFileSync(file));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const pin = '37fa8b1bad4b6012013182fa1f78ac3288aa1a77';
const profiles = read(join(root, 'scripts/bird-data/profiles.json'));
const atlas = read(join(pilot, 'plates.json'));
const regular = readCollections();
const calibrationPath = join(output, 'cache/live-calibration.json');
const calibration = read(calibrationPath);
const calibrationHash = sha(readFileSync(calibrationPath));
const [names, flags] = process.argv.slice(2).reduce(([names, flags], arg) => {
  (arg.startsWith('--') ? flags : names).push(arg);
  return [names, flags];
}, [[], []]);
assert.ok(names.length && flags.every((flag) => flag === '--fetch-plates'), 'Provide one or more quoted scientific names');

function put(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  const bytes = encode(data);
  writeFileSync(tmp, bytes);
  renameSync(tmp, file);
  return { path: file, sha256: sha(bytes) };
}

function encode(data) {
  if (Buffer.isBuffer(data)) return data;
  return Buffer.from(typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n');
}

function audibleRms(buffer) {
  const frames = [];
  for (let begin = 0; begin < buffer.length; begin += 960) frames.push(rms(buffer, begin, Math.min(begin + 960, buffer.length)));
  const gate = Math.max(0.000316, Math.max(...frames) / 10);
  const active = frames.filter((level) => level > gate);
  assert.ok(active.length);
  return Math.sqrt(active.reduce((sum, level) => sum + level ** 2, 0) / active.length);
}

async function plateBytes(plate) {
  assert.ok(/^[a-f0-9]{64}$/.test(plate.sha256) && /^[a-z_0-9-]+\.(png|webp|jpeg|jpg)$/.test(plate.file), 'PLATE_REVIEW_REQUIRED');
  const cache = join(output, 'cache/plates', plate.file);
  const archived = join(oldArtifacts, 'atlas', plate.file);
  let bytes = existsSync(cache) ? readFileSync(cache) : existsSync(archived) ? readFileSync(archived) : undefined;
  if (!bytes && flags.includes('--fetch-plates')) {
    assert.equal(new URL(plate.download).protocol, 'https:');
    const response = await fetch(plate.download, { redirect: 'error', signal: AbortSignal.timeout(20000) });
    assert.ok(response.ok, `PLATE_HTTP_${response.status}`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  assert.ok(bytes, 'APPROVED_PLATE_MISSING (use --fetch-plates)');
  assert.equal(sha(bytes), plate.sha256, 'PLATE_SHA_MISMATCH');
  if (!existsSync(cache)) put(cache, bytes);
  return bytes;
}

function independentReview(evidence, bird, inventory, renderDirectory) {
  if (!evidence) return;
  const plan = read(join(root, evidence.plan));
  assert.equal(plan.upstream, pin);
  const sources = read(join(root, plan.sourceManifest)).recordings;
  const originals = join(root, evidence.originals);
  const inputs = [plan.species[bird.id].fit, plan.species[bird.id].holdout].map((id) => sources.find((record) => record.id === id));
  for (const record of inputs) assert.equal(sha(readFileSync(join(originals, record.file))), record.sha256);
  const reference = inputs[1];
  const python = process.env.BIRDSCAPE_QUALITY_PYTHON;
  let report;
  let origin;
  if (python) {
    const key = sha(JSON.stringify({ plan, inputs })).slice(0, 16);
    const store = join(output, 'holdout', `${bird.id}-${key}`);
    const archived = join(store, 'holdout/syllables.jsonl');
    if (!existsSync(archived)) {
      const pending = `${store}.${process.pid}`;
      execFileSync(python, [join(root, 'scripts/review-bird-recordings.py'), evidence.plan, originals, pending], { cwd: root });
      try { renameSync(pending, store); }
      catch (error) {
        if (!['EEXIST', 'ENOTEMPTY'].includes(error.code) || !existsSync(archived)) throw error;
        rmSync(pending, { recursive: true });
      }
    }
    const result = execFileSync(python, [join(root, 'scripts/compare-pilot-holdout.py'), inventory,
      renderDirectory, join(store, 'holdout'), '--review', evidence.plan, '--originals', originals], { cwd: root, encoding: 'utf8' });
    report = JSON.parse(result.trim());
    origin = 'REMEASURED_FROM_PACKAGE_RENDER';
  } else if (existsSync(join(root, evidence.archivedReport))) {
    assert.deepEqual(read(join(root, evidence.archivedInventory)).species.find(({ id }) => id === bird.id), bird);
    report = read(join(root, evidence.archivedReport));
    origin = 'EXACT_SHARD_ARCHIVED_MEASUREMENT';
  }
  if (report) {
    assert.equal(report.bird, bird.id);
    assert.equal(report.independentRecording, evidence.id);
    return { ...report, origin, reference };
  }
}

async function build(name) {
  const start = performance.now();
  assert.match(name, /^[A-Z][a-z]+ [a-z-]+$/);
  const id = name.toLowerCase().replace(' ', '_');
  assert.ok(!regular.birds.some((bird) => bird.id === id || bird.scientific === name), 'ALREADY_IN_FORMAL_LIBRARY');
  const audit = read(join(output, 'audits', `${id}.json`));
  const shard = readFileSync(join(output, 'cache', `live-${id}.json`));
  assert.equal(audit.upstream, pin);
  assert.equal(audit.shardSha256, sha(shard));
  assert.equal(audit.calibrationSha256, calibrationHash);
  assert.ok(audit.pointCountsMatch, 'PRODUCTION_MEMBER_MISMATCH');
  assert.ok(audit.recordings.length > 0 && audit.recordings.every((row) => row.status === 'OK'), 'RECORDING_REVIEW_REQUIRED');
  const bird = JSON.parse(shard);
  assert.equal(bird.scientific, name);
  assert.equal(bird.id, id);
  const profile = profiles[name];
  const plate = profile?.plate ?? atlas[id];
  const directory = join(output, 'candidates', id);
  const inventory = put(join(directory, 'inventory.json'), { species: [bird] });
  const provenance = put(join(directory, 'provenance.json'), audit);
  const renderDirectory = join(directory, 'render');
  const renderLog = execFileSync(process.execPath, [join(root, 'scripts/verify-pilot.mjs'), inventory.path,
    provenance.path, renderDirectory, calibrationPath], { encoding: 'utf8' });
  const worklet = JSON.parse(renderLog.trim());
  const vowels = Object.fromEntries(bird.syllables.map((note) => [note.id, note]));
  const song = bird.songs[0];
  const songNotes = song.sequence.map((id) => vowels[id]);
  const reference = await render(songNotes, song.gaps, { calibration, gain: 0.65 });
  const uncorrected = audibleRms(reference.signal);
  const correction = Math.min(2.8, Math.max(0.5, 0.040 / uncorrected));
  const corrected = await render(songNotes, song.gaps, { calibration, gain: 0.65 * correction });
  const peak = corrected.signal.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);
  assert.ok(peak > 0 && peak < 1 && corrected.signal.every(Number.isFinite));
  writeWav(join(directory, 'calibrated.wav'), corrected.signal);
  const quality = { id, worklet, implementedSignal: { sampleRate: SAMPLE_RATE, uncorrectedRms: uncorrected,
    calibratedRms: audibleRms(corrected.signal), peak, gainCorrection: correction }, independence: 'NOT_VERIFIED',
    humanSoundQuality: 'NOT_VERIFIED', allPhrasesMeasured: bird.songs.length, promoted: false };
  const independent = independentReview(profile?.independent, bird, inventory.path, renderDirectory);
  if (independent) {
    quality.independentComparison = independent;
    quality.independence = 'PARTIAL (different calls may be represented)';
  }
  const python = process.env.BIRDSCAPE_QUALITY_PYTHON;
  quality.spectralPitch = independent?.measurements ?? (python ? JSON.parse(execFileSync(python,
    [join(root, 'scripts/compare-pilot-holdout.py'), inventory.path, renderDirectory, '--pitch-only'],
    { encoding: 'utf8' })).measurements : null);
  const candidateEvidence = put(join(directory, 'quality.json'), quality);
  let imageBytes;
  let imageState = 'PLATE_REVIEW_REQUIRED';
  if (plate?.species === name) {
    try {
      imageBytes = await plateBytes(plate);
      put(join(directory, plate.file), imageBytes);
      imageState = 'HASH_AND_SPECIES_MATCH';
    } catch (error) { imageState = error.message; }
  }
  const details = profile && put(join(directory, 'profile.json'), { species: name, english: profile.english, chinese: profile.chinese,
    historical: profile.historical, order: profile.order, family: profile.family, range: profile.range, habitat: profile.habitat,
    voice: profile.voice, sources: profile.sources, taxonomy: profile.taxonomy, taxonomyVersion: profile.taxonomyVersion,
    plate: imageBytes ? plate : null });
  const summary = { name, syllables: bird.syllables.length, phrases: bird.songs.length, imageState,
    originalLinksVerified: audit.recordings.filter(({ evidence }) => evidence.originalSourceVerified).length,
    recordings: audit.recordings.length, maxF0ErrorPercent: Math.max(...worklet.measurements.map((m) => m.errorPercent)),
    worstSpectralTypeMedianPercent: quality.spectralPitch ? Math.max(...quality.spectralPitch.map((m) => m.medianPitchErrorPct)) : null,
    privatePreview: 'REVIEW_PENDING', publicDistribution: profile?.rights?.publicDistribution ?? 'pending',
    quality: relative(root, candidateEvidence.path), profile: details ? relative(root, details.path) : null };
  if (!imageBytes || !quality.independentComparison || profile?.rights?.privatePreview !== 'approved') {
    return { ...summary, machineSeconds: (performance.now() - start) / 1000 };
  }
  const pack = join(output, 'private-packs', id);
  const files = {};
  const writePack = (name, data) => {
    const bytes = encode(data);
    const file = `${sha(bytes).slice(0, 16)}-${name}`;
    const { path, sha256 } = put(join(pack, file), bytes);
    return { path: relative(pack, path), sha256 };
  };
  files.inventory = writePack('inventory.json', readFileSync(inventory.path));
  files.originalShard = writePack('original-shard.json', shard);
  files.names = writePack('names.json', { entries: [{ id, scientific: name, english: profile.english, chinese: profile.chinese,
    source: profile.taxonomy, version: profile.taxonomyVersion }] });
  files.calibration = writePack('calibration.json', { [id]: correction });
  files.syrinxCalibration = writePack('syrinx-calibration.json', readFileSync(calibrationPath));
  files.provenance = writePack('provenance.json', readFileSync(provenance.path));
  const { licence: license, licenceSource: licenseSource, ...illustration } = plate;
  files.exhibits = writePack('exhibits.json', [{ id, synthesisId: id, scientific: name, english: profile.english,
    chinese: profile.chinese, historical: profile.historical, order: profile.order, family: profile.family,
    range: profile.range, habitat: profile.habitat, voice: profile.voice, sources: profile.sources,
    plate: { ...illustration, license, licenseSource, mapping: profile.plateMapping } }]);
  files.forest = writePack('forest.json', profile.forest);
  const evidence = writePack('quality.json', readFileSync(candidateEvidence.path));
  files.credits = writePack('credits.json', { recordings: audit.recordings.map(({ id, evidence, metadataSha256 }) => ({ ...evidence,
    id, source: evidence.originalSource ?? evidence.metadataSource, rightsHolder: evidence.recordist, metadataSha256 })),
    quality: { [id]: { approved: false, privatePreview: true, evidence } }, rights: { [id]: profile.rights } });
  const images = { [id]: writePack(plate.file, imageBytes) };
  const pending = join(pack, `.manifest-${process.pid}.json`);
  put(pending, { schema: 1, parameterFormat: 'lyrebird-inventory-v1', id: `production-${id}`,
    status: 'private-preview', sourceKind: 'lyrebird-production', version: profile.version,
    source: `https://github.com/sha5b/Lyrebird/tree/${pin}`, attribution: 'Lyrebird and recording contributors (credits.json)',
    license: 'CC-BY-NC-SA-4.0', species: [id], files, images });
  try {
    const verified = readCollections(undefined, undefined, { previewManifest: pending });
    assert.ok(verified.birds.some((bird) => bird.id === id));
    renameSync(pending, join(pack, 'manifest.json'));
  } finally {
    rmSync(pending, { force: true });
  }
  return { ...summary, privatePreview: 'PACKAGE_VALIDATED', pack: relative(root, pack), machineSeconds: (performance.now() - start) / 1000 };
}

const outcomes = [];
for (const name of new Set(names)) {
  try { outcomes.push(await build(name)); }
  catch (error) { outcomes.push({ name, error: error.message }); }
}
put(join(output, 'pack-summary.json'), outcomes);
console.log(JSON.stringify(outcomes, null, 2));
if (outcomes.some(({ error }) => error)) process.exitCode = 1;
