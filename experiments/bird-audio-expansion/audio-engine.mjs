import { Soundscape } from './natural.mjs';

const layers = [
  { attenuation: 0.86, cutoff: 16000, pan: 0.40, delay: 0.15, capacity: 1 },
  { attenuation: 0.53, cutoff: 6600, pan: 0.93, delay: 1.30, capacity: 2 },
  { attenuation: 0.32, cutoff: 3300, pan: 1.08, delay: 2.75, capacity: 1 }
];
const cacheLimit = 12 * 1024 * 1024;
const releaseTime = 0.12;
const sampleVoices = new Set(['erithacus_rubecula', 'phylloscopus_collybita']);
const usesSamples = (mode, id) => mode === 'recorded' || (mode === 'hybrid' && sampleVoices.has(id));
const seed = (initial) => {
  let state = initial;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
};

function placeholder(bird) {
  const syllables = bird.sample.map(({ duration }, i) => ({ id: String(i), dur: Math.max(duration, bird.synth[i].duration) }));
  return { id: bird.id, syllables, songs: syllables.map(({ id }) => ({ id, gaps: [], sequence: [id] })) };
}

export class PilotForest {
  constructor(catalog, mode, seedNumber, solo) {
    this.catalog = solo ? catalog.filter(({ id }) => id === solo) : catalog.filter(({ forest }) => forest !== false);
    if (!this.catalog.length || !['synth', 'recorded', 'hybrid'].includes(mode)) throw new Error('Unknown pilot scene');
    this.mode = mode;
    this.seedNumber = seedNumber;
    this.context = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
    this.cache = new Map();
    this.sources = new Set();
    this.layers = [];
    this.notes = [];
    this.active = [];
    this.cacheBytes = 0;
    this.abort = new AbortController();
    this.schedule = { phrases: 0, physical: 0, recorded: 0, notes: 0, dropped: 0, peakVoices: 0, maxLookahead: 0,
      maxSources: 0, maxQueue: 0, minPan: 1, maxPan: -1, both: 0, bySpecies: {} };
  }

  async start() {
    try {
      const ctx = this.context;
      await Promise.all([ctx.resume(), ctx.audioWorklet.addModule('./meter.js')]);
      const useSynth = this.catalog.some(({ id }) => !usesSamples(this.mode, id));
      if (useSynth) await ctx.audioWorklet.addModule('./syrinx.js');
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      const limiter = ctx.createWaveShaper();
      limiter.oversample = '2x';
      const scale = ctx.createGain();
      scale.gain.value = 1 / 4;
      limiter.curve = Float32Array.from({ length: 8193 }, (_, i) => {
        const x = (i / 4096 - 1) * 4, a = Math.abs(x);
        return a <= 0.62 ? x : Math.sign(x) * (0.62 + 0.30 * Math.tanh((a - 0.62) / 0.30));
      });
      const meter = new AudioWorkletNode(ctx, 'pilot-meter', { numberOfInputs: 1, outputChannelCount: [2] });
      meter.port.onmessage = ({ data }) => { this.measurement = data; };
      this.meter = meter;
      this.master.connect(scale).connect(limiter).connect(meter).connect(ctx.destination);
      for (const [index, profile] of layers.entries()) {
        const roster = this.catalog.filter(({ layer }) => index === layer);
        if (!roster.length) continue;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = profile.cutoff;
        const distance = ctx.createGain();
        distance.gain.value = profile.attenuation;
        filter.connect(distance).connect(this.master);
        const node = roster.some(({ id }) => !usesSamples(this.mode, id))
          ? new AudioWorkletNode(ctx, 'syrinx-processor', { outputChannelCount: [2] }) : null;
        if (node) node.connect(filter);
        this.layers.push({ profile, roster, filter, distance, node, index });
      }
      for (const bird of this.catalog) {
        if (!usesSamples(this.mode, bird.id)) continue;
        for (const clip of bird.sample) {
          const response = await fetch(clip.path, { signal: this.abort.signal });
          if (!response.ok) throw new Error('Phrase unavailable: ' + clip.path);
          const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
          const bytes = buffer.length * buffer.numberOfChannels * 4;
          if (this.cacheBytes + bytes > cacheLimit) throw new Error('Pilot phrase cache exceeded its 12 MiB budget');
          this.cacheBytes += bytes;
          this.cache.set(clip.path, buffer);
        }
      }
      if (this.abort.signal.aborted) return;
      const start = ctx.currentTime + 0.10;
      for (const layer of this.layers) {
        layer.scene = new Soundscape(layer.roster.map(placeholder), { mode: 'dawn', density: 1, interval: 1,
          maxVoices: layer.profile.capacity, minutes: 0, spatial: { pan: layer.profile.pan, initialDelay: layer.profile.delay } },
        start, seed(this.seedNumber + 827 * layer.index));
      }
      this.started = ctx.currentTime;
      this.setVolume(this.volume ?? 0.8);
      this.timer = setInterval(() => this.tick(), 30);
      this.tick();
    } catch (error) {
      await this.close();
      throw error;
    }
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value)));
    if (!this.master || this.closing) return;
    this.master.gain.cancelAndHoldAtTime(this.context.currentTime);
    this.master.gain.linearRampToValueAtTime(this.volume, this.context.currentTime + releaseTime);
  }

  tick() {
    const now = this.context.currentTime;
    this.active = this.active.filter(({ end }) => end > now);
    for (const layer of this.layers) {
      layer.scene.tick(now + 0.025, (entry) => this.queue(layer, entry));
    }
    this.notes = this.notes.filter((note) => {
      if (note.when > now + 0.16) return true;
      if (note.when >= now - 0.04) {
        this.schedule.maxLookahead = Math.max(this.schedule.maxLookahead, note.when - now);
        note.node.port.postMessage({ type: 'note', when: note.when, syllable: note.syllable, gain: note.gain, pan: note.pan });
        this.schedule.notes++;
      } else this.schedule.dropped++;
      return false;
    });
  }

  queue(layer, entry) {
    const bird = layer.roster.find(({ id }) => id === entry.bird.id);
    const index = Number(entry.phrase.song.id);
    const recorded = usesSamples(this.mode, bird.id);
    const clip = (recorded ? bird.sample : bird.synth)[index];
    const { start, gain, pan, boutStart } = entry;
    const end = start + clip.duration;
    if (recorded) {
      const source = this.context.createBufferSource();
      const envelope = this.context.createGain();
      const position = this.context.createStereoPanner();
      source.buffer = this.cache.get(clip.path);
      position.pan.value = Math.max(-1, Math.min(1, pan));
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(gain * clip.gain, start + 0.010);
      envelope.gain.setValueAtTime(gain * clip.gain, end - 0.010);
      envelope.gain.linearRampToValueAtTime(0, end);
      source.connect(envelope).connect(position).connect(layer.filter);
      this.sources.add(source);
      source.onended = () => {
        source.disconnect(); envelope.disconnect(); position.disconnect();
        this.sources.delete(source);
      };
      source.start(start);
      this.schedule.recorded++;
    } else {
      let when = start;
      clip.notes.forEach((syllable, index) => {
        this.notes.push({ node: layer.node, when, syllable, gain: gain * clip.gain, pan });
        when += syllable.dur + (clip.gaps[index] ?? 0);
      });
      this.schedule.physical++;
    }
    const stats = this.schedule.bySpecies[bird.id] ??= { phrases: 0, slots: {}, bouts: 0, gapCount: 0, gapSum: 0, shortestGap: null, longestGap: 0, lastEnd: null };
    if (stats.lastEnd !== null) {
      const gap = start - stats.lastEnd;
      stats.gapCount++;
      stats.gapSum += gap;
      stats.shortestGap = Math.min(stats.shortestGap ?? gap, gap);
      stats.longestGap = Math.max(stats.longestGap, gap);
    }
    stats.lastEnd = end;
    stats.phrases++;
    if (boutStart) stats.bouts++;
    stats.slots[index] = (stats.slots[index] ?? 0) + 1;
    this.active.push({ start, end, recorded });
    const overlaps = this.active.filter((event) => event.start <= start && event.end > start);
    if (overlaps.some((event) => event.recorded) && overlaps.some((event) => !event.recorded)) this.schedule.both++;
    this.schedule.peakVoices = Math.max(this.schedule.peakVoices, overlaps.length);
    this.schedule.phrases++;
    this.schedule.minPan = Math.min(this.schedule.minPan, pan);
    this.schedule.maxPan = Math.max(this.schedule.maxPan, pan);
    this.schedule.maxSources = Math.max(this.schedule.maxSources, this.sources.size);
    this.schedule.maxQueue = Math.max(this.schedule.maxQueue, this.notes.length);
    this.schedule.maxLookahead = Math.max(this.schedule.maxLookahead, start - this.context.currentTime);
  }

  snapshot() {
    const m = this.measurement;
    return { audioSeconds: this.context.currentTime - (this.started ?? this.context.currentTime), state: this.context.state,
      mode: this.mode, cacheBytes: this.cacheBytes, cacheCount: this.cache.size, sources: this.sources.size, pending: this.notes.length,
      ...this.schedule, meter: m ? { ...m, rms: Math.sqrt(m.squares / m.frames), activeRms: Math.sqrt(m.activeSquares / Math.max(1, m.active)) } : null };
  }

  close() {
    return this.closing ??= this.release();
  }

  async release() {
    this.abort.abort();
    clearInterval(this.timer);
    this.notes = [];
    this.active = [];
    const ctx = this.context;
    if (this.master && ctx.state === 'running') {
      this.master.gain.cancelAndHoldAtTime(ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(0, ctx.currentTime + releaseTime);
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    for (const source of this.sources) { source.stop(); source.disconnect(); }
    this.sources.clear();
    for (const layer of this.layers) {
      layer.node?.port.postMessage({ type: 'panic' });
      layer.node?.disconnect();
      layer.filter.disconnect();
      layer.distance.disconnect();
    }
    this.cache.clear();
    this.cacheBytes = 0;
    if (this.meter) { this.meter.port.onmessage = null; this.meter.disconnect(); }
    this.master?.disconnect();
    if (ctx.state !== 'closed') await ctx.close();
  }
}
