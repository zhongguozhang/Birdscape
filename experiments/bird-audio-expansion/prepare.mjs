import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { render, SAMPLE_RATE } from '../../vendor/lyrebird/app/scripts/lib/worklet-host.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const out = resolve(process.argv[2] ?? join(root, 'artifacts/audio-expansion-pilot/listening'));
const historical = join(root, 'artifacts/v031/refit');
const inputs = [...read(join(root, 'data/pilots/european-woodland.json')).recordings,
  ...read(join(root, 'data/pilots/eurasian-gardens-followup-sources-v031.json')).recordings];
const plans = read(join(here, 'clip-plan.json')).roster;
const plates = read(join(here, 'plates.json'));
const archive = read(join(historical, 'v031-inventory.json')).species;
const garden = join(root, 'artifacts/v031/gardens');
const dove = join(root, 'artifacts/v031/spotted-dove');
const doveFit = join(out, '../refit/dove-v031.json');
const archivedBirds = [...archive, ...(existsSync(doveFit) ? read(doveFit) : read(join(garden, 'inventory.json'))).species];
const spectrumPath = join(out, '../refit/spectrum.json');
const fitPlan = read(join(root, 'data/pilots/european-woodland-v031.json')).species;
const spectralFit = existsSync(spectrumPath) ? read(spectrumPath).species : [];
const provenance = [];
mkdirSync(join(out, 'audio'), { recursive: true });
for (const name of ['index.html', 'audio-engine.mjs', 'listening.mjs', 'meter.js']) copyFileSync(join(here, name), join(out, name));
const natural = readFileSync(join(root, 'src/lib/natural.ts'), 'utf8');
writeFileSync(join(out, 'natural.mjs'), ts.transpileModule(natural, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText);
copyFileSync(join(root, 'vendor/lyrebird/app/src/lib/audio/worklets/syrinx-processor.js'), join(out, 'syrinx.js'));

function loudness(signal) {
  const squares = [];
  let peak = 0;
  for (let i = 0; i < signal.length; i += 960) {
    const block = signal.subarray(i, i + 960);
    squares.push(block.reduce((sum, x) => sum + x * x, 0) / block.length);
    for (const x of block) peak = Math.max(peak, Math.abs(x));
  }
  const gate = Math.max(0.0000001, Math.max(...squares) / 100);
  const active = squares.filter((value) => value >= gate);
  const rms = Math.sqrt(active.reduce((sum, x) => sum + x, 0) / active.length);
  assert.ok(Number.isFinite(rms) && rms > 0);
  return { rms, peak, gain: Math.min(24, 0.065 / rms, 0.48 / peak) };
}

function decode(original) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', original, '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 'f32le', '-'], { maxBuffer: 64 << 20 });
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

function plateFor(id) {
  const plate = plates[id];
  if (!plate) return null;
  const input = join(out, '../atlas', plate.file);
  if (!existsSync(input)) return null;
  assert.equal(createHash('sha256').update(readFileSync(input)).digest('hex'), plate.sha256);
  mkdirSync(join(out, 'plates'), { recursive: true });
  copyFileSync(input, join(out, 'plates', plate.file));
  return { ...plate, path: './plates/' + plate.file };
}

function wave(path, signal, gain = 1) {
  const bytes = Buffer.alloc(44 + signal.length * 2);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(SAMPLE_RATE, 24); bytes.writeUInt32LE(SAMPLE_RATE * 2, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36);
  bytes.writeUInt32LE(signal.length * 2, 40);
  for (let i = 0; i < signal.length; i++) bytes.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, signal[i] * gain))), 44 + i * 2);
  writeFileSync(path, bytes);
}
const slug = (name) => name.replaceAll(/[^a-zA-Z0-9_-]/g, '_');
const urlFor = (name) => './audio/' + encodeURIComponent(name);
const draw = (bird, slot) => {
  if (!slot || !bird.grammar) return bird.songs[0];
  let state = slot + 20261201;
  const rng = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const g = bird.grammar;
  const sequence = [g.start[Math.floor(rng() * g.start.length)]];
  const gaps = [];
  while (sequence.length < 4 + slot) {
    let spin = rng();
    const previous = sequence.at(-1);
    const pick = Object.entries(g.transitions[previous] ?? {}).find(([, weight]) => (spin -= weight) <= 0)?.[0];
    if (!pick || pick === 'end') break;
    gaps.push(g.gaps?.[previous + '>' + pick] ?? 0.09);
    sequence.push(pick);
  }
  return sequence.length >= 2 ? { sequence, gaps } : bird.songs[0];
};

async function phrases(bird, n, key, calibration = null) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const song = draw(bird, i), notes = song.sequence.map((id) => bird.syllables.find((x) => x.id === id));
    assert.ok(notes.every(Boolean));
    const dur = notes.reduce((acc, note) => acc + note.dur, 0) + song.gaps.reduce((a, b) => a + b, 0);
    const { signal } = await render(notes, song.gaps, { calibration });
    const measured = loudness(signal);
    const name = bird.id + '-' + key + '-' + (i + 1) + '.wav';
    wave(join(out, 'audio', name), signal, measured.gain);
    list.push({ notes, gaps: song.gaps, duration: dur, path: urlFor(name), ...measured });
  }
  return list;
}

const catalog = [];
for (const plan of plans) {
  const bird = archivedBirds.find(({ id }) => id === plan.id);
  assert.ok(bird);
  const origin = inputs.find(({ id }) => id === plan.recording);
  const original = join(plan.forest === false ? dove : historical, 'originals', origin.file);
  const digest = createHash('sha256').update(readFileSync(original)).digest('hex');
  assert.equal(digest, origin.sha256);
  const name = slug(origin.id) + '.' + basename(original).split('.').at(-1);
  copyFileSync(original, join(out, 'audio', name));
  const samples = decode(original);
  const segments = plan.spans.map(([start, end], index) => {
    assert.ok(end * SAMPLE_RATE <= samples.length);
    const clip = samples.subarray(Math.round(start * SAMPLE_RATE), Math.round(end * SAMPLE_RATE));
    const name = plan.id + '-phrase-' + (index + 1) + '.wav', fit = loudness(clip);
    wave(join(out, 'audio', name), clip);
    const matched = name.replace('.wav', '-matched.wav');
    if (index === 0) wave(join(out, 'audio', matched), clip, fit.gain);
    return { path: urlFor(name), matched: index === 0 ? urlFor(matched) : null, duration: clip.length / SAMPLE_RATE, start, end, ...fit };
  });
  const synthesized = await phrases(bird, segments.length, 'model');
  const rematch = spectralFit.find(({ id }) => id === plan.id);
  catalog.push({ id: plan.id, zh: plan.zh, scientific: bird.scientific, layer: plan.layer, forest: plan.forest !== false,
    fittedFrom: inputs.find(({ id }) => id === (fitPlan[plan.id]?.fit ?? 'xc497557')), origin: { ...origin, path: urlFor(name) },
    sample: segments, synth: synthesized, plate: plateFor(plan.id), alternative: rematch ? (await phrases(rematch, 1, 'spectrum'))[0] : null });
  provenance.push({ species: bird.scientific, recording: origin.id, transforms: ['timestamp crop', '48 kHz mono PCM', '10 ms playback edge ramp'],
    source: origin.source, recordist: origin.recordist, licence: origin.license, sha256: digest, spans: plan.spans });
}

const extraPath = join(out, '../route-a-ready.json');
const production = [];
if (existsSync(extraPath)) {
  const approved = read(extraPath);
  const calibration = read(approved.calibration);
  for (const entry of approved.species) {
    if (!(entry.complete && entry.recordings?.every((source) => source.licence && source.recordist && source.species === entry.scientific))) continue;
    const bird = read(entry.path);
    const matched = await phrases(bird, 1, 'upstream', calibration);
    const reference = catalog.find(({ id }) => id === bird.id);
    const comparison = reference ? { original: reference.sample[0].matched, own: reference.synth[0].path, origin: reference.origin } : null;
    const syllableTracks = [];
    for (const note of bird.syllables) {
      const { signal } = await render([note], [], { calibration });
      const name = bird.id + '-upstream-syllable-' + slug(note.id) + '.wav';
      const measured = loudness(signal);
      wave(join(out, 'audio', name), signal, measured.gain);
      syllableTracks.push({ id: note.id, path: urlFor(name) });
    }
    production.push({ id: entry.id, zh: entry.zh, scientific: bird.scientific, syllableTracks,
      track: { path: matched[0].path, peak: matched[0].peak, rms: matched[0].rms, gain: matched[0].gain },
      comparison, recordings: entry.recordings, plate: plateFor(entry.id) });
  }
}

writeFileSync(join(out, 'catalog.json'), JSON.stringify({ species: catalog, production, attribution: provenance }, null, 2) + '\n');
console.log(`Prepared ${catalog.length} species, ${catalog.reduce((n, bird) => n + bird.sample.length, 0)} field phrases and ${production.length} gated production comparisons at ${out}`);
