<script lang="ts">
  import { onMount } from 'svelte';
  import type { ForestAudio } from '../forest';
  import { livingPath, loadPlate } from './catalog';

  type Frame = ReturnType<ForestAudio['heroMotion']>;
  type Renderer = { setMode(mode: string): void; dispose(): void; redraw(): void; metrics(): unknown };
  let { id, file, name, frame, rate = 15 }: {
    id: string; file: string; name: string; frame: () => Frame; rate?: number;
  } = $props();
  let holder: HTMLElement;
  let showing = $state(false);
  let fallback = $state<string>();
  let ratio = $state('');
  let renderer: Renderer | undefined;
  export function metrics() { return renderer?.metrics(); }
  export function stop() {
    renderer?.dispose();
    renderer = undefined;
  }

  onMount(() => {
    const abort = new AbortController();
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const load = async () => {
      const meta = await loadPlate(id, abort.signal);
      if (abort.signal.aborted) return;
      const assetBase = livingPath + id + '/';
      fallback = assetBase + meta.original;
      ratio = `${meta.width} / ${meta.height}`;
      if (media.matches) return;
      const path = livingPath + 'engine/renderer.mjs';
      const mod = await import(/* @vite-ignore */ path);
      if (abort.signal.aborted) return;
      const motion = { get checked() { return !media.matches; } };
      const view = await mod.createGallery({ stage: holder, meta, assetBase, production: true, orbit: motion,
        fps: { value: rate }, angle: { value: 0 }, view: { pitch: 0 },
        motion,
        audio: { frame, mouth: () => frame()?.mouth ?? 0, running: false },
        failed: () => { showing = false; stop(); } });
      if (abort.signal.aborted) { view.dispose(); return; }
      renderer = view;
      view.setMode('hybrid');
      showing = true;
    };
    const visibility = () => renderer?.redraw();
    document.addEventListener('visibilitychange', visibility);
    void load().catch(error => {
      if (!abort.signal.aborted) console.warn('Living Plate, using the historical plate:', error);
    });
    return () => { abort.abort(); document.removeEventListener('visibilitychange', visibility); stop(); };
  });
</script>

<div class="living-plate" class:showing bind:this={holder} style:aspect-ratio={ratio || undefined}>
  <img src={fallback ?? file} alt={name} draggable="false" />
</div>

<style>
  .living-plate { display:grid;grid-template:1fr / 1fr; position:relative; min-height:1px; min-width:0;
    max-width:100%;max-height:min(76vh,920px);aspect-ratio:auto;overflow:hidden;
    mask-image:linear-gradient(to right,transparent,black 2.5%,black 97.5%,transparent),
      linear-gradient(to bottom,transparent,black 2.5%,black 97.5%,transparent);
    mask-composite:intersect; mix-blend-mode:multiply; }
  img { grid-area:1/1; width:100%;height:100%;max-height:inherit;object-fit:contain; }
  .showing img { opacity:0; }
  .living-plate :global(canvas) { position:absolute;inset:0;width:100%;height:100%; }
</style>
