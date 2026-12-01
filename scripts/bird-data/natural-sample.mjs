import assert from 'node:assert/strict';
import { Soundscape } from '../../src/lib/natural.ts';
import { render, rms, SAMPLE_RATE } from '../../vendor/lyrebird/app/scripts/lib/worklet-host.mjs';

export async function naturalSample(bird, calibration, seconds = 40) {
  let seed = 3497;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const engine = new Soundscape([bird], { mode: 'single', minutes: seconds / 60, density: 1,
    maxVoices: 1, interval: 1, spatial: { pan: 0, initialDelay: 0.15 } }, 0, random);
  const notes = [], phrases = [];
  for (let time = 0; time < seconds; time += 0.035) {
    engine.tick(time, ({ start, phrase, boutStart }) => {
      phrases.push({ start, end: start + phrase.duration, id: phrase.song.id, boutStart });
      for (const { syllable, offset } of phrase.notes) notes.push({ syllable, at: start + offset });
    });
  }
  assert.ok(phrases.length > 1);
  const gaps = notes.slice(1).map(({ at }, index) => Math.max(0, at - notes[index].at - notes[index].syllable.dur));
  const rendered = await render(notes.map(({ syllable }) => syllable), gaps, { calibration, gain: 0.65, tail: 0 });
  const signal = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  const offset = Math.round((notes[0].at - rendered.marks[0].start) * SAMPLE_RATE);
  signal.set(rendered.signal.subarray(0, signal.length - offset), offset);
  const peak = signal.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  assert.ok(signal.every(Number.isFinite) && peak > 0 && peak < 1);
  return { signal, peak, rms: rms(signal), seconds: signal.length / SAMPLE_RATE, phrases };
}
