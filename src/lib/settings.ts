import forestDefaults from '../../data/forest-defaults.json';
import type { ForestPreferences } from './forest';
import museumDefaults from '../../data/museum-defaults.json';
import type { MuseumPreferences } from './museum';
import dictionary from '../../data/i18n.json';
import type { Mode } from './natural';
import type { Loudness } from './output';

export type Language = 'zh' | 'en';
export type Settings = MuseumPreferences & ForestPreferences & {
  idleMinutes: number; volume: number; muted: boolean; density: number; maxVoices: number;
  clock: boolean; auto: boolean; language: Language | 'system'; mode: Mode;
  minutes: number; interval: number; loudness: Loudness; birdIds: string[]; soloBird: string;
  saverDisplays: 'primary' | 'all';
};
export const defaults: Settings = {
  ...museumDefaults as MuseumPreferences,
  ...forestDefaults as ForestPreferences,
  idleMinutes: 5, volume: 0.18, muted: false, density: 1, maxVoices: 2, clock: true, auto: true,
  language: 'system', mode: 'forest', minutes: 0, interval: 1, loudness: 'enhanced', birdIds: [], soloBird: 'parus_minor',
  saverDisplays: 'primary'
};
export const words = dictionary;
export type LoginState = 'off' | 'on' | 'approval' | 'unavailable';
export type Desktop = {
  ready(kind: 'settings' | 'saver' | 'mirror'): void;
  systemLanguage(): Promise<string>;
  load(): Promise<Settings>;
  save(settings: Settings): Promise<Settings>;
  loginStatus?(): Promise<LoginState>;
  setLogin?(on: boolean): Promise<LoginState>;
  preview(in3D?: boolean): Promise<void>;
  lastMuseumExhibit(): Promise<string | undefined>;
  rememberMuseumExhibit(id: string): void;
  currentMirrorExhibit?(): Promise<string | undefined>;
  onMirrorExhibit?(callback: (id: string) => void): () => void;
  dismiss(): void;
  onStop(callback: () => void): void;
};
