import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import inventory from '../vendor/lyrebird/data/inventory.json' with { type: 'json' };
import { readCollections } from './collections.mjs';
import words from '../data/i18n.json' with { type: 'json' };
import { Soundscape, modes } from '../src/lib/natural.ts';
import { PhysicalVoice, SampleVoice } from '../src/lib/voice.ts';
import { softLimit } from '../src/lib/output.ts';

assert.deepEqual(Object.keys(words.zh).sort(), Object.keys(words.en).sort());
assert.equal(createHash('sha256').update(readFileSync(
  'vendor/lyrebird/app/src/lib/audio/worklets/syrinx-processor.js')).digest('hex'),
'1382092dfa90a82577f81338edc1947694d8f222289e5d4208d732907bd270a4');

const { birds: official } = readCollections();
assert.ok(inventory.species.every((bird) => official.some(({ id }) => id === bird.id)));
for (const { names } of official) {
  assert.ok(names.chinese === null || /[\p{Script=Han}]/u.test(names.chinese));
}

function seeded(initial) {
  let state = initial;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
function run(mode, seed, interval = 1, maxVoices = 2) {
  const scene = { mode, density: 1, interval, maxVoices, minutes: 30 };
  const birds = mode === 'single' ? [inventory.species.find((bird) => bird.grammar)] : inventory.species.slice(0, 5);
  const engine = new Soundscape(birds, scene, 0, seeded(seed));
  const events = [];
  let active = [];
  for (let frame = 0; frame < 36020; frame++) {
    engine.tick(frame / 20, (entry) => {
      active = active.filter((until) => until > entry.start);
      active.push(entry.start + entry.phrase.duration);
      assert.ok(active.length <= maxVoices);
      assert.ok(active.at(-1) <= 1800);
      events.push({
        bird: entry.bird.id, bout: entry.boutStart, start: entry.start, end: active.at(-1),
        motif: entry.phrase.notes.map((note) => note.syllable.id).join('/')
      });
    });
  }
  assert.ok(engine.finished(1800));
  return events;
}
function describe(events) {
  const last = new Map();
  const pauses = [];
  const bouts = new Map();
  const seenBouts = new Set();
  let repeatedPhrases = 0, subsequentPhrases = 0, totalBouts = 0;
  for (const event of events) {
    const prior = last.get(event.bird);
    if (prior) {
      pauses.push(event.start - prior.end);
      subsequentPhrases++;
      if (prior.motif === event.motif) repeatedPhrases++;
    }
    last.set(event.bird, event);
    if (event.bout) {
      if (bouts.has(event.bird)) seenBouts.add(bouts.get(event.bird));
      bouts.set(event.bird, event.bird + ':');
      totalBouts++;
    }
    bouts.set(event.bird, bouts.get(event.bird) + ',' + event.motif);
  }
  for (const bout of bouts.values()) seenBouts.add(bout);
  const sorted = pauses.sort((a, b) => a - b);
  return { phrases: events.length, bouts: totalBouts, adjacentPhraseRepeat: repeatedPhrases / subsequentPhrases,
    repeatedBoutFraction: 1 - seenBouts.size / totalBouts,
    pauseSeconds: [0.1, 0.5, 0.9].map((p) => Number(sorted[Math.floor(p * sorted.length)].toFixed(2))) };
}

const forest = run('forest', 19);
assert.deepEqual(forest, run('forest', 19));
assert.notDeepEqual(forest, run('forest', 20));
assert.ok(run('forest', 19, 2).length < forest.length);
assert.ok(run('quiet', 19).length < forest.length);
assert.ok(new Set(run('single', 19).map((event) => event.motif)).size > 1);
run('dawn', 21, 0.5, 4);

const recorded = { ...official[0], id: 'recorded_voice_fixture', songs: [], syllables: [] };
const takes = ['a', 'b', 'c'].map((id) => ({ id, path: `/${id}.ogg`, duration: 0.6, gain: 1, callType: 'call' }));
for (const maxVoices of [1, 2, 4]) {
  const scene = { mode: 'dawn', density: 2.5, interval: 0.5, maxVoices, minutes: 2,
    spatial: { initialDelay: 0, pan: 1 } };
  const engine = new Soundscape([recorded, ...official.slice(0, 4)], scene, 0, seeded(19), (bird) =>
    bird.id === recorded.id ? new SampleVoice(bird.id, takes, ({ duration }) => ({ duration })) : new PhysicalVoice(bird));
  let active = [];
  let lastTake;
  let overlap = false;
  for (let frame = 0; frame < 2_400; frame++) {
    engine.tick(frame / 20, ({ phrase, start }) => {
      active = active.filter(({ end }) => end > start);
      const sample = !!phrase.sample;
      active.push({ end: start + phrase.duration, sample });
      assert.ok(active.length <= maxVoices);
      overlap ||= active.some((voice) => voice.sample) && active.some((voice) => !voice.sample);
      if (sample) {
        assert.notEqual(phrase.sample.clip.id, lastTake);
        lastTake = phrase.sample.clip.id;
      }
    });
  }
  assert.ok(lastTake);
  assert.equal(overlap, maxVoices > 1);
}
for (const sample of [-4, -1, -0.5, 0, 0.5, 1, 4]) {
  const limited = softLimit(sample);
  assert.ok(Math.abs(limited) < 0.95);
  if (Math.abs(sample) <= 0.6) assert.equal(limited, sample);
}
console.log(JSON.stringify(Object.fromEntries(modes.map((mode) => [mode, describe(run(mode, 19))])), null, 2));
