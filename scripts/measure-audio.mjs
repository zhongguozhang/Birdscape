import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import calibration from '../data/calibration.json' with { type: 'json' };
import { softLimit, outputGain } from '../src/lib/output.ts';
import { loadInventory, render, SAMPLE_RATE, writeWav } from '../vendor/lyrebird/app/scripts/lib/worklet-host.mjs';

function stats(signal, start, duration) {
  const block = signal.subarray(Math.round(start * SAMPLE_RATE), Math.round((start + duration) * SAMPLE_RATE));
  const peak = block.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  let energy = 0, samples = 0;
  for (let i = 0; i < block.length; i += 480) {
    const frame = block.subarray(i, i + 480);
    const square = frame.reduce((sum, value) => sum + value ** 2, 0);
    if (Math.sqrt(square / frame.length) < peak * 0.01) continue;
    energy += square;
    samples += frame.length;
  }
  return { peak, rms: Math.sqrt(energy / samples), samples };
}

const rows = [];
for (const bird of loadInventory().species) {
  for (const syllable of bird.syllables) {
    const levels = [];
    for (const gain of [1, 0.65]) {
      const { signal, marks } = await render([syllable], [], { gain });
      levels.push(stats(signal, marks[0].start, syllable.dur));
    }
    rows.push({ bird: bird.id, syllable: syllable.id, level: syllable.level, am: syllable.am,
      raw: levels[0], baseline: levels[1] });
  }
}
console.log(JSON.stringify(rows, null, 2));

const sampleDir = process.argv[2];
if (sampleDir) {
  mkdirSync(sampleDir, { recursive: true });
  const owl = loadInventory().species.find((bird) => bird.id === 'strix_aluco');
  const song = owl.songs[0];
  const syllables = song.sequence.map((id) => owl.syllables.find((note) => note.id === id));
  const original = await render(syllables, song.gaps, { gain: 0.65 });
  const enhanced = await render(syllables, song.gaps, { gain: 0.65 * calibration[owl.id] });
  writeWav(join(sampleDir, 'v010-tawny-owl.wav'), original.signal);
  writeWav(join(sampleDir, 'v011-tawny-owl-enhanced.wav'),
    enhanced.signal.map((sample) => softLimit(sample * outputGain.enhanced)));
}
