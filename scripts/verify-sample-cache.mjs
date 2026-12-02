import assert from 'node:assert/strict';
import { SampleBank, sampleCacheLimit } from '../src/lib/samples.ts';

const requests = [];
const originalFetch = globalThis.fetch;
let pending = [];
globalThis.fetch = (url, { signal }) => {
  requests.push({ url, signal });
  return Promise.resolve(new Response(new Uint8Array([0])));
};
const audio = { numberOfChannels: 1, duration: 8, length: 8 * 48_000 };
const bank = new SampleBank({ decodeAudioData: () => new Promise((resolve) => pending.push(resolve)) });
const clips = Array.from({ length: Math.floor(sampleCacheLimit / (audio.length * 4)) + 2 },
  (_, index) => ({ id: String(index), path: '/' + index, duration: audio.duration }));
const settle = () => new Promise((resolve) => setImmediate(resolve));
async function finishBatch() {
  await settle();
  for (const resolve of pending) resolve(audio);
  pending = [];
  await settle();
}

try {
  assert.ok(clips.length * audio.length * 4 > sampleCacheLimit);
  for (const clip of clips.slice(0, 4)) assert.equal(bank.get(clip), undefined);
  assert.equal(requests.length, 3);
  await finishBatch();
  assert.equal(bank.get(clips[0]), audio);
  for (const clip of clips.slice(3)) {
    assert.equal(bank.get(clip), undefined);
    await finishBatch();
  }
  assert.equal(bank.get(clips.at(-1)), audio);
  assert.equal(bank.get(clips[1]), undefined);
  assert.equal(requests.at(-1).url, clips[1].path);
  bank.close();
  assert.ok(requests.every(({ signal }) => signal.aborted));
  await finishBatch();
  assert.equal(bank.get(clips.at(-1)), 'unavailable');
  console.log('PASS bounded decoding, LRU eviction, aborted fetch and release');
} finally {
  bank.close();
  globalThis.fetch = originalFetch;
}
