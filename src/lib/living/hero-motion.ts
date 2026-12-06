import type { Entry } from '../natural';

const resolution = 50;
const envelopes = new WeakMap<AudioBuffer, Float32Array>();
function envelope(buffer: AudioBuffer) {
  const prior = envelopes.get(buffer);
  if (prior) return prior;
  const pcm = buffer.getChannelData(0);
  const count = Math.ceil(buffer.duration * resolution);
  const values = new Float32Array(count);
  const step = buffer.sampleRate / resolution;
  for (let i = 0; i < count; i++) {
    let sum = 0, n = 0;
    const end = Math.min(pcm.length, Math.floor((i + 1) * step));
    for (let j = Math.floor(i * step); j < end; j += 8) {
      sum += pcm[j] ** 2;
      n++;
    }
    values[i] = Math.max(0, Math.min(1, Math.sqrt(sum / Math.max(1, n)) * 9 - .11));
  }
  envelopes.set(buffer, values);
  return values;
}

export class HeroMotion {
  #serial = 0;
  #actor?: { id: string; individual: number };
  #phrase?: { entry: Entry; shape?: Float32Array };
  starts = 0;
  cancellations = 0;

  set(id: string) {
    this.cancel();
    this.#actor = { id, individual: ++this.#serial };
  }

  cancel() {
    if (this.#phrase || this.#actor) this.cancellations++;
    this.#actor = undefined;
    this.#phrase = undefined;
  }

  schedule(entry: Entry) {
    if (this.#actor?.id !== entry.bird.id) return;
    this.#phrase = { entry, shape: entry.phrase.sample && envelope(entry.phrase.sample.buffer) };
    this.starts++;
  }

  frame(id: string, now: number) {
    if (this.#actor?.id !== id || !this.#phrase) return;
    const { entry, shape } = this.#phrase;
    const position = now - entry.start;
    if (position < 0) return;
    if (position >= entry.phrase.duration) { this.#phrase = undefined; return; }
    let mouth = 0;
    if (shape) {
      const bin = position * resolution, index = Math.floor(bin), mix = bin - index;
      const before = shape[index] ?? 0, after = shape[index + 1] ?? 0;
      mouth = before + (after - before) * mix;
    } else {
      for (const { syllable, offset } of entry.phrase.notes) {
        const t = position - offset;
        if (t < 0 || t >= syllable.dur) continue;
        const attack = Math.max(.007, Math.min(.025, syllable.dur * .14));
        const release = Math.max(.02, syllable.dur * .24);
        mouth = Math.max(mouth, Math.min(1, t / attack, (syllable.dur - t) / release) * Math.min(1, .38 + syllable.level * .66));
      }
    }
    return { speciesId: id, individual: this.#actor.individual, start: entry.start, duration: entry.phrase.duration,
      source: shape ? 'sample' : 'physical', mouth, throat: mouth * .48 };
  }
}
