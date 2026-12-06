import catalog from '../../data/catalog.generated.json';
import { birds, hasDistributionRecordings, recordings, voiceSource, type Bird, type VoiceMode } from './catalog';
import { Soundscape, type Entry, type Mode } from './natural';
import { limiterCurve, type Loudness } from './output';
import type { Settings } from './settings';
import { createSyrinx, loadSyrinx } from './syrinx';
import { SampleBank, SamplePlayer } from './samples';
import { PhysicalVoice, SampleVoice } from './voice';
import { HeroMotion } from './living/hero-motion';

export const forestScenes = ['dawn', 'afternoon', 'valley', 'night', 'solo'] as const;
export type ForestPreferences = {
  forestScene: typeof forestScenes[number]; forestHero: number; forestBackground: number;
  forestDepth: number; forestVoices: number; forestActivity: 'hushed' | 'natural' | 'lively';
  forestVoice: VoiceMode;
};
type MixSettings = Pick<Settings, 'volume' | 'muted' | 'loudness' | 'forestHero' | 'forestBackground' | 'forestDepth'>;
type Note = { when: number; syllable: Bird['syllables'][number]; gain: number; pan: number };
type Layer = ReturnType<ForestAudio['layer']>;
const boosts: Record<Loudness, number> = { standard: 3.0, enhanced: 4.4, high: 6.4 };
const scale = 32;
const activityDensity = { hushed: 0.65, natural: 1, lively: 1.22 };
const responseChance = { hushed: 0.10, natural: 0.21, lively: 0.25 };
const profiles: Record<Exclude<ForestPreferences['forestScene'], 'solo'>, {
  mode: Mode; density: number; counts: [number, number]
}> = {
  dawn: { mode: 'dawn', density: 1, counts: [4, 7] },
  afternoon: { mode: 'forest', density: 0.84, counts: [3, 5] },
  valley: { mode: 'forest', density: 0.95, counts: [4, 8] },
  night: { mode: 'quiet', density: 0.82, counts: [3, 4] }
};
type Regions = Record<string, { day: string[]; afternoon: string[]; valley: string[]; night: string[] }>;
function regionFor(regions: Regions, id: string, current?: string) {
  const matches = Object.keys(regions).filter((key) => [...regions[key].day, ...regions[key].night].includes(id));
  return current && matches.includes(current) ? current : matches[0];
}
function bounded(value: number, fallback: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

export class ForestAudio {
  private readonly context = new AudioContext({ latencyHint: 'interactive' });
  private readonly master = this.context.createGain();
  private room?: ConvolverNode;
  readonly analyser = this.context.createAnalyser();
  private readonly layers: Layer[] = [];
  private timer?: ReturnType<typeof setInterval>;
  private region: string | undefined;
  private staging?: { region: string | undefined; at: number };
  private deadline = Infinity;
  private onComplete?: () => void;
  private closing?: Promise<void>;
  private mixing: MixSettings;
  private foreground = false;
  private alternateBackground = false;
  private readonly regions: Regions;
  private readonly mode: VoiceMode;
  private readonly activityPhase?: number;
  private readonly sampleBank?: SampleBank;
  private readonly visualMotion?: HeroMotion;

  private constructor(private readonly settings: Settings, motion: boolean) {
    if (motion) this.visualMotion = new HeroMotion();
    this.mixing = settings;
    this.regions = settings.museumCollection === 'distribution' ? catalog.distributionRegions : catalog.regions;
    this.mode = settings.museumCollection === 'distribution' && !hasDistributionRecordings ? 'physical' : settings.forestVoice;
    if (this.mode !== 'physical') this.sampleBank = new SampleBank(this.context);
    if (this.mode === 'mixed') this.activityPhase = Math.random() * Math.PI * 2;
  }

  static async create(settings: Settings, motion = false) {
    const audio = new ForestAudio(settings, motion);
    try {
      if (audio.mode === 'sample') await audio.context.resume();
      else await loadSyrinx(audio.context);
      audio.connect();
      return audio;
    } catch (error) {
      await audio.close();
      throw error;
    }
  }

  private connect() {
    const input = this.context.createGain();
    input.gain.value = 1 / scale;
    const limiter = this.context.createWaveShaper();
    limiter.curve = limiterCurve(scale);
    limiter.oversample = '2x';
    this.master.gain.value = 0;
    this.master.connect(input).connect(limiter).connect(this.analyser).connect(this.context.destination);
    if (this.settings.forestScene !== 'solo') {
      const impulse = this.context.createBuffer(2, Math.ceil(this.context.sampleRate * 0.31), this.context.sampleRate);
      // Short deterministic ambience, with no external asset or shared dry panning.
      let seed = 27;
      for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
        const samples = impulse.getChannelData(channel);
        for (let i = Math.floor(this.context.sampleRate * 0.018); i < samples.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          samples[i] = (seed / 2147483648 - 1) * (1 - i / samples.length) ** 4;
        }
      }
      this.room = this.context.createConvolver();
      this.room.buffer = impulse;
      this.room.connect(this.master);
    }
    this.layers.push(this.layer());
    if (this.settings.forestScene !== 'solo') this.layers.push(this.layer(), this.layer());
    this.setMix(this.mixing);
    this.timer = setInterval(() => this.flush(), 35);
  }

  private layer() {
    const filter = this.context.createBiquadFilter();
    const synth = this.mode === 'sample' ? undefined : createSyrinx(this.context, filter);
    const samples = this.sampleBank ? new SamplePlayer(this.context, filter) : undefined;
    filter.type = 'lowpass';
    filter.Q.value = 0.707;
    const dry = this.context.createGain();
    const send = this.context.createGain();
    const envelope = this.context.createGain();
    envelope.gain.value = 0;
    filter.connect(envelope).connect(dry).connect(this.master);
    if (this.room) envelope.connect(send).connect(this.room);
    return { synth, samples, filter, dry, send, envelope, pending: [] as Note[], scene: undefined as Soundscape | undefined,
      active: [] as { bird: string; start: number; end: number }[] };
  }

  private ramp(parameter: AudioParam, value: number, seconds: number) {
    const now = this.context.currentTime;
    parameter.cancelAndHoldAtTime(now);
    parameter.linearRampToValueAtTime(value, now + seconds);
  }

  setMix(settings: MixSettings) {
    if (this.closing) return;
    this.mixing = settings;
    const depth = bounded(settings.forestDepth, 0.7);
    const volume = bounded(settings.volume, 0.18);
    this.ramp(this.master.gain, settings.muted ? 0 : volume ** 0.85 * boosts[settings.loudness], 0.14);
    const background = bounded(settings.forestBackground, 0.72);
    const hero = bounded(settings.forestHero, 1);
    const dry = [hero, background * (0.85 - 0.23 * depth), background * (0.70 - 0.30 * depth)];
    const cutoffs = [18000, 13000 - 7600 * depth, 9000 - 6500 * depth];
    const wet = [0, 0.12, 0.25];
    this.layers.forEach((layer, i) => {
      this.ramp(layer.dry.gain, dry[i], 0.18);
      this.ramp(layer.filter.frequency, cutoffs[i], 0.18);
      this.ramp(layer.send.gain, dry[i] * wet[i] * depth * (this.mode === 'physical' ? 1 : 0.35), 0.18);
    });
  }

  finishAfter(minutes: number, onComplete: () => void) {
    if (minutes > 0) {
      this.deadline = this.context.currentTime + minutes * 60;
      this.onComplete = onComplete;
    }
  }

  dimHero() {
    if (this.closing) return;
    this.visualMotion?.cancel();
    const layer = this.layers[0];
    layer.scene = undefined;
    layer.pending = [];
    this.ramp(layer.envelope.gain, 0, 0.55);
  }

  setHero(bird: Bird) {
    if (this.closing) return;
    if (!voiceSource(bird, this.mode, this.settings.museumCollection)) throw new Error(`Voice unavailable for ${bird.id}`);
    const now = this.context.currentTime;
    this.reset(this.layers[0]);
    this.visualMotion?.set(bird.id);
    this.layers[0].scene = new Soundscape([bird], { ...this.settings, mode: 'single', minutes: 0,
      maxVoices: 1, spatial: { pan: 0.26, initialDelay: 0.15 } }, now, Math.random, this.voiceFor);
    this.ramp(this.layers[0].envelope.gain, 1, this.foreground ? 0.65 : 0.25);
    this.foreground = true;
    if (this.settings.forestScene === 'solo') return;
    const region = regionFor(this.regions, bird.id, this.region);
    if (region === (this.staging ? this.staging.region : this.region)) return;
    if (this.region === undefined && !this.staging) this.populate(region, now);
    else {
      for (const layer of this.layers.slice(1)) {
        layer.scene = undefined;
        layer.pending = [];
        this.ramp(layer.envelope.gain, 0, 0.65);
      }
      this.staging = { region, at: now + 0.7 };
    }
  }

  private reset(layer: Layer) {
    layer.scene = undefined;
    layer.pending = [];
    layer.active = [];
    layer.synth?.reset();
    layer.samples?.stop();
  }

  private voiceFor = (bird: Bird) => voiceSource(bird, this.mode, this.settings.museumCollection) === 'sample'
    ? new SampleVoice(bird.id, recordings[bird.id].clips, (clip) => this.sampleBank!.get(clip)) : new PhysicalVoice(bird);

  private populate(region: string | undefined, now: number) {
    this.region = region;
    const scene = this.settings.forestScene;
    if (scene === 'solo') return;
    const profile = profiles[scene];
    const middleCap = this.settings.forestVoices === 4 ? 1 : 2;
    const activity = this.settings.forestActivity;
    const caps = activity === 'lively' ? [3, 4] : activity === 'hushed' ? [1, 1] : [middleCap, this.settings.forestVoices - 1 - middleCap];
    const group = region ? this.regions[region] : undefined;
    const pool = (group?.[scene === 'dawn' ? 'day' : scene] ?? []).flatMap((id) => {
      const bird = birds.find((candidate) => candidate.id === id);
      return bird && voiceSource(bird, this.mode, this.settings.museumCollection) ? [bird] : [];
    });
    this.layers.slice(1).forEach((layer, i) => {
      this.reset(layer);
      if (!pool.length) return;
      const offset = Math.floor(Math.random() * pool.length);
      const roster = Array.from({ length: profile.counts[i] }, (_, index) => pool[(index + offset) % pool.length]);
      layer.scene = new Soundscape(roster, { ...this.settings, mode: profile.mode, minutes: 0,
        density: this.settings.density * profile.density * activityDensity[activity] * (i ? 0.87 : 1),
        maxVoices: caps[i], spatial: { pan: i ? 1.1 : 0.94, initialDelay: i ? 3.2 : 1.2,
          responseChance: responseChance[activity], activityPhase: this.activityPhase } }, now, Math.random, this.voiceFor);
      this.ramp(layer.envelope.gain, 1, 0.6);
    });
  }

  private flush() {
    const now = this.context.currentTime;
    if (now >= this.deadline) {
      const complete = this.onComplete;
      void this.close().then(complete).catch(console.error);
      return;
    }
    if (this.staging && now >= this.staging.at) {
      const { region } = this.staging;
      this.staging = undefined;
      this.populate(region, now);
    }
    for (const layer of this.layers) layer.active = layer.active.filter(({ end }) => end + 0.02 > now);
    const hushed = this.settings.forestActivity === 'hushed' && this.layers.length === 3;
    this.alternateBackground = !this.alternateBackground;
    const order = hushed && this.alternateBackground ? [this.layers[0], this.layers[2], this.layers[1]] : this.layers;
    for (const layer of order) {
      // The quiet preset reserves one foreground slot and shares one between both background layers.
      const companion = hushed && layer !== this.layers[0] ? this.layers[layer === this.layers[1] ? 2 : 1] : undefined;
      layer.scene?.tick(now, (entry) => {
        this.enqueue(layer, entry);
        if (entry.boutStart) {
          for (const neighbor of this.layers) if (neighbor !== layer) neighbor.scene?.hear(now);
        }
      }, companion?.active.length ? 0 : undefined);
      layer.pending = layer.pending.filter((note) => {
        if (note.when > now + 0.18) return true;
        if (note.when >= now - 0.05) layer.synth?.note({ ...note, type: 'note' });
        return false;
      });
    }
  }

  private enqueue(layer: Layer, entry: Entry) {
    const { bird, phrase, gain, pan, start } = entry;
    if (phrase.sample) {
      layer.samples!.play(phrase.sample.buffer, start, phrase.sample.clip.gain * gain, pan);
    }
    const correction = bird.gainCorrection;
    for (const { syllable, offset } of phrase.notes) {
      layer.pending.push({ when: start + offset, syllable, gain: 0.65 * correction * gain, pan });
    }
    layer.active.push({ bird: bird.id, start, end: start + phrase.duration });
    if (layer === this.layers[0]) this.visualMotion?.schedule(entry);
  }

  heroMotion(id: string) {
    return this.visualMotion?.frame(id, this.context.currentTime);
  }

  get activeBirdIds() {
    const now = this.context.currentTime;
    return this.layers.flatMap(({ active }) =>
      active.filter(({ start, end }) => start <= now && end > now).map(({ bird }) => bird));
  }

  metrics() {
    const samples = this.layers.reduce((sum, layer) => sum + (layer.samples?.active ?? 0), 0);
    const worklets = this.layers.reduce((sum, layer) => sum + (layer.synth?.activeNodes ?? 0), 0);
    const running = this.context.state !== 'closed';
    return {
      state: this.context.state, cache: this.sampleBank?.metrics(), samples, worklets,
      nodes: running ? 4 + Number(Boolean(this.room)) + this.layers.length * 4 + worklets + samples * 3 : 0,
      voices: this.activeBirdIds.length,
      scheduled: this.layers.reduce((sum, layer) => sum + layer.pending.length, 0),
      scheduling: running && !this.closing,
      ...(this.visualMotion && { motion: { starts: this.visualMotion.starts, cancellations: this.visualMotion.cancellations } })
    };
  }

  close() {
    this.visualMotion?.cancel();
    this.closing ??= this.release();
    return this.closing;
  }

  private async release() {
    clearInterval(this.timer);
    this.staging = undefined;
    this.onComplete = undefined;
    for (const layer of this.layers) {
      layer.scene = undefined;
      layer.pending = [];
    }
    if (this.layers.length && this.context.state === 'running') {
      this.ramp(this.master.gain, 0, 0.12);
      await new Promise((resolve) => setTimeout(resolve, 145));
    }
    for (const layer of this.layers) {
      layer.active = [];
      layer.synth?.close();
      layer.samples?.stop();
    }
    this.sampleBank?.close();
    this.layers.length = 0;
    await this.context.close();
  }
}
