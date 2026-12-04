import catalog from '../../data/catalog.generated.json';
import { birds, inCollection, type VoiceMode } from './catalog';

export const exhibits = catalog.exhibits;
export const personalMuseum = catalog.personalMuseum;
export type Exhibit = (typeof exhibits)[number];

export type MuseumPreferences = {
  museum: boolean;
  museumCollection: 'distribution' | 'personal' | 'all';
  museumDuration: number;
  museumOrder: 'sequence' | 'random' | 'favorites' | 'fixed';
  museumLanguage: 'zh' | 'en' | 'both';
  museumLayout: 'auto' | 'center' | 'wide';
  museumBird: string;
  museumFavorites: string[];
  museumInfo: boolean;
  museumWave: boolean;
  museumBrightness: number;
};

export const museumWords = {
 zh: {
  title: '鸟类博物馆', enable: '使用博物馆屏保', bird: '固定鸟类', favorites: '收藏鸟类',
  collection: '馆藏', distribution: '正式馆藏', personal: '个人馆藏', all: '全部馆藏', empty: '暂无通过审核的个人馆藏。',
  interval: '展陈时长', order: '轮播方式', sequence: '顺序', random: '随机', fixed: '固定单鸟',
  language: '展签语言', chinese: '简体中文', english: 'English', both: '中英双语', layout: '图谱布局',
  auto: '自动适配', center: '居中', wide: '左右', detail: '显示科普信息', wave: '实时声波',
  brightness: '图谱亮度', seconds: '秒', minutes: '分钟', favoritesHint: '收藏为空时按顺序展示全部。',
  speciesCount: '{count} 种', playableCount: '当前馆藏和声音来源可播放 {count} 种。',
  range: '分布', habitat: '栖息环境', activity: '活动', voice: '鸣叫', archive: '馆藏图谱',
  unavailable: '本地图谱无法加载。', audioError: '鸟鸣音频无法启动。',
  physicalVoice: '实时合成鸟鸣', sampleVoice: '真实鸟鸣录音', auditionVoice: '本机试听'
 },
 en: {
  title: 'Bird Museum', enable: 'Use the museum screensaver', bird: 'Fixed species', favorites: 'Favorites',
  collection: 'Collection', distribution: 'Distribution', personal: 'Personal Museum', all: 'All exhibits', empty: 'No approved personal exhibits yet.',
  interval: 'Time per plate', order: 'Rotation', sequence: 'Sequential', random: 'Random', fixed: 'Fixed species',
  language: 'Label language', chinese: '简体中文', english: 'English', both: 'Bilingual', layout: 'Plate layout',
  auto: 'Automatic', center: 'Centered', wide: 'Side by side', detail: 'Show species notes', wave: 'Live waveform',
  brightness: 'Plate brightness', seconds: 'sec', minutes: 'min', favoritesHint: 'An empty favorites list shows the full collection in order.',
  speciesCount: '{count} species', playableCount: 'Current collection and voice settings can play {count} species.',
  range: 'Range', habitat: 'Habitat', activity: 'Activity', voice: 'Voice', archive: 'Plate archive',
  unavailable: 'The local plates could not load.', audioError: 'Birdsong audio could not start.',
  physicalVoice: 'Live synthesized birdsong', sampleVoice: 'Field-recorded birdsong', auditionVoice: 'Local audition'
 }
} as const;

export function collectionExhibits(collection: MuseumPreferences['museumCollection'], mode: VoiceMode = 'physical') {
  const allowed = new Set(birds.filter((bird) => inCollection(bird, collection, mode)).map(({ id }) => id));
  return exhibits.filter(({ id }) => allowed.has(id));
}

export function museumDeck(settings: MuseumPreferences & { forestVoice?: VoiceMode }) {
  const available = collectionExhibits(settings.museumCollection, settings.forestVoice);
  if (!available.length) return available;
  if (settings.museumOrder === 'fixed') {
    return [available.find((item) => item.id === settings.museumBird) ?? available[0]];
  }
  if (settings.museumOrder === 'favorites') {
    const favorites = available.filter((item) => settings.museumFavorites.includes(item.id));
    if (favorites.length) return favorites;
  }
  return available;
}

export function nextExhibit(deck: Exhibit[], previous: Exhibit | undefined, random: boolean, rng = Math.random) {
  if (!random || deck.length < 2) return deck[(deck.indexOf(previous!) + 1) % deck.length];
  const candidates = deck.filter((item) => item !== previous);
  return candidates[Math.floor(rng() * candidates.length)];
}
