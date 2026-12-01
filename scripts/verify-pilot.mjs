import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { contourAt, measureF0, render, rms, SAMPLE_RATE, writeWav } from '../vendor/lyrebird/app/scripts/lib/worklet-host.mjs';

const [inventory, manifest, evidence, calibrationFile] = process.argv.slice(2);
if (!inventory || !manifest || !evidence) {
  throw new Error('Usage: node scripts/verify-pilot.mjs learned.json recording-provenance.json evidence-directory [calibration.json]');
}
const { species } = JSON.parse(await readFile(inventory, 'utf8'));
const { recordings } = JSON.parse(await readFile(manifest, 'utf8'));
assert.ok(species.length);
const calibration = calibrationFile ? JSON.parse(await readFile(calibrationFile, 'utf8')) : null;
await mkdir(join(evidence, 'syllables'), { recursive: true });
for (const bird of species) {
  const sources = recordings.filter(({ scientific }) => scientific === bird.scientific);
  assert.ok(sources.length, `No provenance for ${bird.scientific}`);
  const ids = new Set(bird.syllables.map(({ id }) => id));
  if (bird.grammar) {
    const { start, transitions } = bird.grammar;
    assert.ok(start.length && start.every((id) => ids.has(id)));
    for (const [from, weights] of Object.entries(transitions)) {
      assert.ok(ids.has(from));
      assert.ok(Object.entries(weights).every(([id, weight]) => (id === 'end' || ids.has(id)) && weight > 0));
      assert.ok(Math.abs(Object.values(weights).reduce((sum, weight) => sum + weight, 0) - 1) < 0.001);
    }
  }
  const measurements = [];
  for (const syllable of bird.syllables) {
    const { signal } = await render([syllable], [], { calibration });
    const expected = contourAt(syllable, 0.5);
    const half = Math.min(syllable.dur * 0.2, Math.max(syllable.dur * 0.06, 8 / expected));
    const a = (0.02 + syllable.dur / 2 - half) * SAMPLE_RATE;
    const b = (0.02 + syllable.dur / 2 + half) * SAMPLE_RATE;
    const hz = measureF0(signal, a, b);
    const level = rms(signal, a, b);
    const peak = signal.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    assert.ok(signal.every(Number.isFinite) && peak < 1 && peak > 0 && level > 0);
    const first = Math.round(0.02 * SAMPLE_RATE);
    const end = Math.round((0.04 + syllable.dur) * SAMPLE_RATE);
    writeWav(join(evidence, 'syllables', `${bird.id}-${syllable.id}.wav`), signal.subarray(first, end));
    measurements.push({ id: syllable.id, hz, expected, errorPercent: Math.abs(hz / expected - 1) * 100,
      rms: level, peak, fit: syllable.learned });
  }
  for (const song of bird.songs) {
    assert.ok(song.sequence.length && song.gaps.length === song.sequence.length - 1);
    assert.ok(song.gaps.every((gap) => gap >= 0));
    const notes = song.sequence.map((id) => {
      assert.ok(ids.has(id));
      return bird.syllables.find((syllable) => syllable.id === id);
    });
    const { signal } = await render(notes, song.gaps, { calibration });
    assert.ok(signal.every(Number.isFinite) && rms(signal) > 0);
    writeWav(join(evidence, `${bird.id}-${song.id}.wav`), signal);
  }
  console.log(JSON.stringify({ bird: bird.id, recordings: sources.map(({ id }) => id), measurements }));
}
