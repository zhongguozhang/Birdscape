import catalog from '../../data/catalog.generated.json';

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

export function birdLabel(bird: Bird, language: 'zh' | 'en') {
  const english = bird.names?.english || bird.common;
  const chinese = bird.names?.chinese;
  if (!chinese) return `${english} · ${bird.scientific}`;
  return language === 'zh' ? `${chinese} · ${english}` : `${english} · ${chinese}`;
}
