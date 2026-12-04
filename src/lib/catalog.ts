import catalog from '../../data/catalog.generated.json';
import type { SampleClip } from './voice';

type Grammar = { start: string[]; transitions: Record<string, Record<string, number>>; gaps?: Record<string, number> };
type Note = { id: string; dur: number; level: number; contour: number[][]; harmonic?: number; calibrated?: boolean };
type Song = { id: string; sequence: string[]; gaps: number[] };
export type Bird = {
  id: string; scientific: string; common: string; syllables: Note[]; songs: Song[]; grammar?: Grammar;
  names: { english: string; chinese: string | null }; gainCorrection: number;
};
// Collection generation checks the manifest and every note before emitting this file.
export const birds = catalog.birds as Bird[];
export const personalSpecies = new Set<string>(catalog.personalSpecies);
export const recordings: Record<string, { clips: SampleClip[]; trial: boolean; distribution?: boolean }> = catalog.recordings;
export const hasRecordings = Object.keys(recordings).length > 0;
export const hasDistributionRecordings = Object.values(recordings).some((voice) => voice.distribution);
export type VoiceMode = 'physical' | 'sample' | 'mixed';

export function voiceSource(bird: Bird, mode: VoiceMode, collection: 'distribution' | 'personal' | 'all') {
  const physical = bird.songs.length > 0;
  if (collection === 'distribution' && !hasDistributionRecordings) return physical ? 'physical' : undefined;
  const recording = recordings[bird.id];
  const sample = !!recording && (collection === 'distribution' ? recording.distribution : collection === 'all' || !recording.trial);
  if (mode === 'sample') return sample ? 'sample' : undefined;
  if (physical) return 'physical';
  if (mode === 'mixed' && sample) return 'sample';
}

export function inCollection(bird: Bird, collection: 'distribution' | 'personal' | 'all', mode: VoiceMode) {
  const source = voiceSource(bird, mode, collection);
  if (!source) return false;
  const local = personalSpecies.has(bird.id) || !bird.songs.length && !recordings[bird.id]?.distribution;
  return collection === 'all' || local === (collection === 'personal');
}

export function birdLabel(bird: Bird, language: 'zh' | 'en') {
  const english = bird.names?.english || bird.common;
  const chinese = bird.names?.chinese;
  if (!chinese) return `${english} · ${bird.scientific}`;
  return language === 'zh' ? `${chinese} · ${english}` : `${english} · ${chinese}`;
}
