import type { Bird } from './catalog.ts';

export const modes = ['single', 'forest', 'dawn', 'quiet'] as const;
export type Mode = typeof modes[number];
export type Phase = 'Resting' | 'Singing' | 'InterPhrasePause' | 'Listening' | 'InterBoutPause';
type Song = Bird['songs'][number];
type Syllable = Bird['syllables'][number];
export type Phrase = { song: Song; notes: { syllable: Syllable; offset: number }[]; duration: number };

export function phraseFor(bird: Bird, song: Song, pace = 1, harmonicScale = 1): Phrase {
  let duration = 0;
  const notes = song.sequence.map((id, index) => {
    const syllable = bird.syllables.find((item) => item.id === id)!;
    const offset = duration;
    duration += syllable.dur;
    if (index < song.sequence.length - 1) duration += (song.gaps[index] ?? 0.06) * pace;
    return { syllable: harmonicScale === 1 || syllable.harmonic === undefined ? syllable :
      { ...syllable, harmonic: Math.min(1, syllable.harmonic * harmonicScale) }, offset };
  });
  return { song, notes, duration };
}

export type Scene = { mode: Mode; density: number; interval: number; maxVoices: number; minutes: number; spatial?: { pan: number; initialDelay: number; responseChance?: number } };
type Individual = {
  bird: Bird; phase: Phase; due: number; remaining: number;
  last?: Song; pan: number; distance: number; harmonicScale: number;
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

  constructor(birds: Bird[], scene: Scene, start: number, random = Math.random) {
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
      bird, phase: 'Resting', due: start + (scene.spatial?.initialDelay ?? 0) + (index === 0 ? 0 : this.between([1, scene.spatial ? 10 : 8])), remaining: 0,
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
    const spacing = this.scene.interval / this.scene.density;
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
      if (boutStart) voice.remaining = Math.floor(this.between([profile.count[0], profile.count[1] + 1]));
      const songs = voice.bird.songs.length > 1 ? voice.bird.songs.filter((song) => song !== voice.last) : voice.bird.songs;
      const song = songs[Math.floor(this.random() * songs.length)];
      const grammar = voice.bird.grammar;
      let rendition = song;
      if (grammar && this.random() < 0.4) {
        const transitions: Record<string, Record<string, number>> = grammar.transitions;
        const sequence = [grammar.start[Math.floor(this.random() * grammar.start.length)]];
        while (sequence.length < song.sequence.length + 2) {
          let roll = this.random();
          const options = Object.entries(transitions[sequence.at(-1)!] ?? {});
          const next = options.find(([, weight]) => (roll -= weight) <= 0)?.[0];
          if (!next || next === 'end') break;
          sequence.push(next);
        }
        if (sequence.length >= 4) rendition = { ...song, sequence,
          gaps: sequence.slice(1).map((next, index) =>
            grammar.gaps?.[`${sequence[index]}>${next}`] ?? song.gaps[index % song.gaps.length] ?? 0.06) };
      }
      const phrase = phraseFor(voice.bird, rendition, this.between([0.88, 1.16]), voice.harmonicScale);
      const start = now + 0.045;
      if (start + phrase.duration > this.end) continue;
      voice.last = song;
      voice.remaining--;
      voice.phase = 'Singing';
      voice.due = start + phrase.duration;
      singing++;
      emit({ bird: voice.bird, phrase, start, boutStart,
        pan: voice.pan + (this.scene.spatial ? 0.045 * Math.sin((now - this.start) / 24 + voice.pan * 4) : 0),
        gain: (this.scene.spatial ? 1 : 1 - 0.45 * voice.distance) * this.between([0.88, 1.12]) });
    }
  }
}
