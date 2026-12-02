import type { Bird } from './catalog.ts';
import { PhysicalVoice, type BirdVoice, type Phrase } from './voice.ts';

export { phraseFor, type Phrase } from './voice.ts';

export const modes = ['single', 'forest', 'dawn', 'quiet'] as const;
export type Mode = typeof modes[number];
export type Phase = 'Resting' | 'Singing' | 'InterPhrasePause' | 'Listening' | 'InterBoutPause';
export type Scene = { mode: Mode; density: number; interval: number; maxVoices: number; minutes: number; spatial?: { pan: number; initialDelay: number; responseChance?: number; activityPhase?: number } };
type Individual = {
  bird: Bird; voice: BirdVoice; phase: Phase; due: number; remaining: number;
  last?: string; pan: number; distance: number; harmonicScale: number;
  rhythm?: { phase: number; period: number; pace: number };
};
export type Entry = { bird: Bird; phrase: Phrase; start: number; gain: number; pan: number; boutStart: boolean };
const profiles = {
  single: { count: [2, 5], phraseGap: [0.7, 2.2], rest: [5, 16], distance: 0.25 },
  forest: { count: [2, 5], phraseGap: [1, 3], rest: [8, 22], distance: 0.48 },
  dawn: { count: [3, 6], phraseGap: [0.6, 2], rest: [5, 15], distance: 0.35 },
  quiet: { count: [1, 3], phraseGap: [2, 5], rest: [17, 42], distance: 0.68 }
};

export class Soundscape {
  private readonly individuals: Individual[];
  private readonly end: number;
  private readonly scene: Scene;
  private readonly random: () => number;
  private readonly start: number;

  constructor(birds: Bird[], scene: Scene, start: number, random = Math.random, voiceFor = (bird: Bird): BirdVoice => new PhysicalVoice(bird)) {
    const clamp = (value: number, min: number, max: number, fallback: number) =>
      Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
    this.scene = { ...scene,
      density: clamp(scene.density, 0.25, 2.5, 1),
      interval: clamp(scene.interval, 0.5, 3, 1),
      maxVoices: Math.floor(clamp(scene.maxVoices, 1, 4, 2))
    };
    this.random = random;
    this.start = start;
    this.end = scene.minutes ? start + scene.minutes * 60 : Infinity;
    this.individuals = birds.map((bird, index) => ({
      bird, voice: voiceFor(bird), phase: 'Resting', due: start + (scene.spatial?.initialDelay ?? 0) + (index === 0 ? 0 : this.between([1, scene.spatial ? 10 : 8])), remaining: 0,
      pan: this.between([-0.75, 0.75]) * (scene.spatial?.pan ?? 1),
      harmonicScale: this.between([0.94, 1.06]),
      distance: Math.min(1, profiles[scene.mode].distance + this.between([-0.2, 0.2])),
      rhythm: scene.spatial ? { phase: this.between([0, Math.PI * 2]), period: this.between([16, 43]), pace: this.between([0.78, 1.24]) } : undefined
    }));
  }

  private between([min, max]: number[]) {
    return min + (max - min) * this.random();
  }

  finished(now: number) { return now >= this.end; }

  hear(now: number) {
    if (!this.scene.spatial || this.random() > (this.scene.spatial.responseChance ?? 0.21)) return;
    const listener = this.individuals.find((voice) =>
      voice.phase === 'InterPhrasePause' && voice.due > now + 1.8);
    if (listener) {
      listener.phase = 'Listening';
      listener.due = now + this.between([0.7, 1.8]);
    }
  }

  tick(now: number, emit: (entry: Entry) => void, capacity = this.scene.maxVoices) {
    if (this.finished(now)) return;
    const profile = profiles[this.scene.mode];
    const phase = this.scene.spatial?.activityPhase;
    const activity = phase === undefined ? 1 : 1 + 0.10 * Math.sin(now * Math.PI * 2 / 118 + phase);
    const spacing = this.scene.interval / (this.scene.density * activity);
    for (const voice of this.individuals) {
      if (voice.phase !== 'Singing' || voice.due > now) continue;
      voice.phase = voice.remaining ? 'InterPhrasePause' : 'InterBoutPause';
      const rhythm = voice.rhythm;
      const pace = rhythm ? rhythm.pace / (1 + 0.22 * Math.sin((now - this.start) / rhythm.period + rhythm.phase)) : 1;
      voice.due += this.between(voice.remaining ? profile.phraseGap : profile.rest) * spacing * pace;
    }
    let singing = this.individuals.filter((voice) => voice.phase === 'Singing').length;
    const ready = this.individuals.filter((voice) => voice.due <= now && voice.phase !== 'Singing')
      .sort((a, b) => a.due - b.due);
    for (const voice of ready) {
      if (singing >= Math.min(this.scene.maxVoices, capacity)) break;
      const boutStart = voice.remaining === 0;
      const remaining = boutStart ? Math.floor(this.between([profile.count[0], profile.count[1] + 1])) : voice.remaining;
      const phrase = voice.voice.phrase(voice.last, this.random, voice.harmonicScale);
      if (!phrase) { voice.due = now + 0.12; continue; }
      const start = now + 0.045;
      if (start + phrase.duration > this.end) continue;
      voice.last = phrase.song.id;
      voice.remaining = remaining - 1;
      voice.phase = 'Singing';
      voice.due = start + phrase.duration;
      singing++;
      emit({ bird: voice.bird, phrase, start, boutStart,
        pan: voice.pan + (this.scene.spatial ? 0.045 * Math.sin((now - this.start) / 24 + voice.pan * 4) : 0),
        gain: (this.scene.spatial ? 1 : 1 - 0.45 * voice.distance) * this.between([0.88, 1.12]) });
    }
  }
}
