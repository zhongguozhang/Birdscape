import type { SampleClip } from './voice';

// The current 48 kHz collection needs about 53 MiB of decoded mono audio.
// Keep the alternating forest regions warm while still decoding on demand.
export const sampleCacheLimit = 64 * 1024 * 1024;

export class SampleBank {
  private readonly cache = new Map<string, { audio: AudioBuffer; bytes: number }>();
  private readonly loading = new Set<string>();
  private readonly failed = new Set<string>();
  private readonly lifetime = new AbortController();
  private bytes = 0;

  constructor(private readonly context: AudioContext) {}

  metrics() {
    return { buffers: this.cache.size, bytes: this.bytes, loading: this.loading.size };
  }

  get(clip: SampleClip): AudioBuffer | 'unavailable' | undefined {
    const key = clip.path;
    if (this.lifetime.signal.aborted || this.failed.has(key)) return 'unavailable';
    const item = this.cache.get(key);
    if (item) {
      this.cache.delete(key);
      this.cache.set(key, item);
      return item.audio;
    }
    if (this.loading.size >= 3 || this.loading.has(key)) return;
    this.loading.add(key);
    void this.load(clip);
  }

  private async load(clip: SampleClip) {
    const signal = this.lifetime.signal;
    try {
      const response = await fetch(clip.path, { signal });
      if (!response.ok) throw new Error(`Recorded phrase returned HTTP ${response.status}`);
      const audio = await this.context.decodeAudioData(await response.arrayBuffer());
      if (signal.aborted) return;
      const bytes = audio.length * audio.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;
      if (audio.numberOfChannels !== 1 || Math.abs(audio.duration - clip.duration) > 0.09 || bytes > sampleCacheLimit) {
        throw new Error('Recorded phrase duration, channels or size differs from the catalog');
      }
      while (this.bytes + bytes > sampleCacheLimit) {
        const oldest = this.cache.keys().next().value!;
        this.bytes -= this.cache.get(oldest)!.bytes;
        this.cache.delete(oldest);
      }
      this.cache.set(clip.path, { audio, bytes });
      this.bytes += bytes;
    } catch (error) {
      if (!signal.aborted) {
        this.failed.add(clip.path);
        console.error(`Recorded phrase ${clip.id}:`, error);
      }
    } finally {
      this.loading.delete(clip.path);
    }
  }

  close() {
    this.lifetime.abort();
    this.cache.clear();
    this.failed.clear();
    this.loading.clear();
    this.bytes = 0;
  }
}

export class SamplePlayer {
  private readonly playing = new Map<AudioBufferSourceNode, () => void>();
  constructor(private readonly context: AudioContext, private readonly destination: AudioNode) {}

  get active() { return this.playing.size; }

  play(buffer: AudioBuffer, start: number, level: number, pan: number) {
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    const position = this.context.createStereoPanner();
    source.buffer = buffer;
    gain.gain.value = level;
    position.pan.value = Math.min(1, Math.max(-1, pan));
    source.connect(gain).connect(position).connect(this.destination);
    const disconnect = () => {
      source.onended = null;
      source.disconnect();
      gain.disconnect();
      position.disconnect();
      this.playing.delete(source);
    };
    this.playing.set(source, disconnect);
    source.onended = disconnect;
    source.start(start);
  }

  stop() {
    for (const [source, disconnect] of this.playing) {
      source.stop();
      disconnect();
    }
  }
}
