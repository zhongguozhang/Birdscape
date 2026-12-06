import bundle from '../../../data/living-plates.json';

export const livingIds = bundle.species;
export const livingPath = `/living-plates/${bundle.revision}/`;

type PlateConfig = {
  original: string; archiveOriginal?: string; paper: string; width: number; height: number;
  layers: { file: string }[];
};
let next: { id: string; abort: AbortController; config: Promise<PlateConfig> } | undefined;

async function plate(id: string, signal?: AbortSignal): Promise<PlateConfig> {
  const response = await fetch(livingPath + id + '/plate.json', { signal });
  if (!response.ok) throw new Error('Living Plate bundle was not found.');
  return response.json();
}

export function loadPlate(id: string, signal: AbortSignal) {
  return next?.id === id ? next.config.catch(() => plate(id, signal)) : plate(id, signal);
}

export function warmNext(id?: string) {
  if (next?.id === id) return;
  next?.abort.abort();
  next = undefined;
  if (!id) return;
  const abort = new AbortController();
  const config = plate(id, abort.signal);
  next = { id, abort, config };
  void config.then((meta) => Promise.allSettled(
    [...new Set([meta.original, ...meta.layers.map(({ file }) => file)])].map(file =>
      fetch(livingPath + id + '/' + file, { signal: abort.signal }).then(response => response.blob())
    ))).catch(() => {});
}
