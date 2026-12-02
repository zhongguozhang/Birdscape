import type { Bird } from './catalog.ts';

type Song = Bird['songs'][number];
type Syllable = Bird['syllables'][number];
type Random = () => number;
export type SampleClip = { id: string; path: string; duration: number; gain: number; callType: string };
export type Phrase = {
  song: { id: string }; notes: { syllable: Syllable; offset: number }[]; duration: number;
  sample?: { clip: SampleClip; buffer: AudioBuffer };
};
export interface BirdVoice {
  readonly speciesId: string;
  readonly source: 'physical' | 'sample';
  phrase(last: string | undefined, random: Random, harmonicScale: number): Phrase | undefined;
}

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

export class PhysicalVoice implements BirdVoice {
  readonly source = 'physical';
  private readonly bird: Bird;
  constructor(bird: Bird) { this.bird = bird; }
  get speciesId() { return this.bird.id; }

  phrase(last: string | undefined, random: Random, harmonicScale: number): Phrase {
    const songs = this.bird.songs.length > 1 ? this.bird.songs.filter((song) => song.id !== last) : this.bird.songs;
    const song = songs[Math.floor(random() * songs.length)];
    const grammar = this.bird.grammar;
    let rendition = song;
    if (grammar && random() < 0.4) {
      const sequence = [grammar.start[Math.floor(random() * grammar.start.length)]];
      while (sequence.length < song.sequence.length + 2) {
        let roll = random();
        const options = Object.entries(grammar.transitions[sequence.at(-1)!] ?? {});
        const next = options.find(([, weight]) => (roll -= weight) <= 0)?.[0];
        if (!next || next === 'end') break;
        sequence.push(next);
      }
      if (sequence.length >= 4) rendition = { ...song, sequence, gaps: sequence.slice(1).map((next, index) =>
        grammar.gaps?.[`${sequence[index]}>${next}`] ?? song.gaps[index % song.gaps.length] ?? 0.06) };
    }
    return phraseFor(this.bird, rendition, 0.88 + (1.16 - 0.88) * random(), harmonicScale);
  }
}

export class SampleVoice implements BirdVoice {
  readonly source = 'sample';
  readonly speciesId: string;
  private pending?: SampleClip;
  private readonly unavailable = new Set<string>();
  private readonly recent: string[] = [];
  private readonly clips: SampleClip[];
  private readonly decode: (clip: SampleClip) => AudioBuffer | 'unavailable' | undefined;
  constructor(speciesId: string, clips: SampleClip[], decode: (clip: SampleClip) => AudioBuffer | 'unavailable' | undefined) {
    this.speciesId = speciesId;
    this.clips = clips;
    this.decode = decode;
  }

  phrase(_last: string | undefined, random: Random): Phrase | undefined {
    const available = this.clips.filter((clip) => !this.unavailable.has(clip.id));
    const recentCount = Math.min(3, Math.max(0, available.length - 1));
    const recent = recentCount ? this.recent.slice(-recentCount) : [];
    const pool = available.filter((clip) => !recent.includes(clip.id));
    if (!pool.length) return;
    this.pending ??= pool[Math.floor(random() * pool.length)];
    const clip = this.pending;
    const buffer = this.decode(clip);
    if (buffer === undefined) return;
    this.pending = undefined;
    if (buffer === 'unavailable') { this.unavailable.add(clip.id); return; }
    this.recent.push(clip.id);
    if (this.recent.length > 3) this.recent.shift();
    return { song: { id: clip.id }, notes: [], duration: buffer.duration, sample: { clip, buffer } };
  }
}
