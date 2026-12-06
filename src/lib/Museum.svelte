<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { ForestAudio } from './forest';
  import { birds, recordings, voiceSource } from './catalog';
  import { museumDeck, museumWords, nextExhibit, type Exhibit } from './museum';
  import type { Desktop, Settings } from './settings';
  import LivingPlate from './living/Plate.svelte';
  import { livingIds, livingPath, loadPlate, warmNext } from './living/catalog';

  let { settings, clock, complete, desktop, mirror = false, living, browserPreview = false }: {
    settings: Settings; clock: string; complete: () => void;
    desktop?: Pick<Desktop, 'lastMuseumExhibit' | 'rememberMuseumExhibit' | 'currentMirrorExhibit' | 'onMirrorExhibit'>;
    mirror?: boolean;
    living?: { species?: string; original?: boolean; rate?: number; seconds?: number };
    browserPreview?: boolean;
  } = $props();
  const transitionMs = 1500;
  let exhibit = $state.raw<Exhibit>();
  let fading = $state(false);
  let failure = $state<'' | 'empty' | 'unavailable' | 'audioError'>('');
  let edition = $state(0);
  let wave = $state<HTMLCanvasElement>();
  let audio: ForestAudio | undefined;
  let plate = $state<LivingPlate>();
  let comparisonFile = $state<string>();
  let optedIn = $state(false);
  let activeSound = $derived(!browserPreview || optedIn);
  const pilotIds = new Set<string>(livingIds);

  function sceneDeck() {
    if (!living) return museumDeck(settings).slice();
    const order = living.species ? 'sequence' : settings.museumOrder;
    return museumDeck({ ...settings, museumOrder: order }).filter(item =>
      pilotIds.has(item.id) && (!living.species || living.species === item.id));
  }

  async function enableSound() {
    if (activeSound || !exhibit || lifetime.signal.aborted) return;
    optedIn = true;
    if (exhibit) await play(exhibit);
  }
  let starting: Promise<ForestAudio> | undefined;
  const lifetime = new AbortController();
  let pendingImages = 0;
  let pendingTimers = 0;
  let primary: 'en' | 'zh' = $derived(settings.museumLanguage === 'en' ? 'en' : 'zh');
  let t = $derived(museumWords[primary]);
  let bilingual = $derived(settings.museumLanguage === 'both');
  let voice = $derived(exhibit && voiceSource(birds.find(({ id }) => id === exhibit?.synthesisId)!, settings.forestVoice, settings.museumCollection));
  let facts = $derived.by(() => {
    const fields: { key: 'range' | 'habitat' | 'activity' | 'voice'; zh?: string | null; en?: string | null }[] = exhibit ? [
      { key: 'range', ...exhibit.range },
      { key: 'habitat', ...exhibit.habitat },
      { key: 'activity', ...exhibit.activity },
      { key: 'voice', ...exhibit.voice }
    ] : [];
    return fields.filter((fact) => fact[primary] || (bilingual && fact.en));
  });

  function pause(ms: number) {
    return new Promise<boolean>((resolve) => {
      if (lifetime.signal.aborted) { resolve(false); return; }
      const finish = (elapsed: boolean) => {
        clearTimeout(timer);
        pendingTimers--;
        lifetime.signal.removeEventListener('abort', cancel);
        resolve(elapsed);
      };
      const cancel = () => finish(false);
      const timer = setTimeout(() => finish(true), ms);
      pendingTimers++;
      lifetime.signal.addEventListener('abort', cancel, { once: true });
    });
  }

  async function sourceFor(item: Exhibit) {
    if (!living) return item.plate.file;
    try {
      const meta = await loadPlate(item.id, lifetime.signal);
      return living.original ? livingPath + item.id + '/' + (meta.archiveOriginal ?? meta.original)
        : livingPath + item.id + '/' + meta.original;
    } catch { return item.plate.file; }
  }

  async function decode(item: Exhibit) {
    const source = await sourceFor(item);
    return new Promise<boolean>((resolve) => {
      if (lifetime.signal.aborted) { resolve(false); return; }
      const image = new Image();
      let settled = false;
      const finish = (success: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        lifetime.signal.removeEventListener('abort', cancel);
        pendingImages--;
        if (!success) image.removeAttribute('src');
        resolve(success);
      };
      const cancel = () => finish(false);
      const timer = setTimeout(cancel, 8000);
      pendingImages++;
      lifetime.signal.addEventListener('abort', cancel, { once: true });
      image.src = source;
      void image.decode().then(() => finish(true), cancel);
    });
  }

  export function metrics() {
    return { images: { visible: Number(Boolean(exhibit)), preload: pendingImages, timers: pendingTimers }, audio: audio?.metrics(), living: plate?.metrics(), exhibit: exhibit?.id };
  }

  export async function stop() {
    lifetime.abort();
    plate?.stop();
    if (living) warmNext();
    await Promise.allSettled([audio?.close(), starting?.then((instance) => instance.close())]);
  }

  async function play(item: Exhibit) {
    if (!activeSound || mirror || lifetime.signal.aborted) return;
    try {
      const { ForestAudio } = await import('./forest');
      if (lifetime.signal.aborted) return;
      const bird = birds.find((candidate) => candidate.id === item.synthesisId && candidate.scientific === item.scientific);
      if (!bird) throw new Error(`Missing catalog voice for ${item.id}`);
      if (!audio) {
        starting ??= ForestAudio.create(settings, Boolean(living));
        const instance = await starting;
        starting = undefined;
        if (lifetime.signal.aborted) { await instance.close(); return; }
        audio = instance;
      }
      // Long decode/authorization can complete after the exhibit has changed.
      if (exhibit?.id === item.id && !fading) audio.setHero(bird);
    } catch (error) {
      starting = undefined;
      console.error('Museum audio:', error);
      await audio?.close().catch(console.error);
      audio = undefined;
      failure = 'audioError';
    }
  }

  async function rotate() {
    const deck = sceneDeck();
    if (!deck.length) { failure = 'empty'; return; }
    const random = !living?.species && settings.museumOrder === 'random';
    const expiry = settings.minutes ? performance.now() + settings.minutes * 60_000 : Infinity;
    const lastId = random ? await desktop?.lastMuseumExhibit().catch(console.warn) : undefined;
    if (lifetime.signal.aborted) return;
    const previous = deck.find((candidate) => candidate.id === lastId);
    let item = nextExhibit(deck, previous, random);
    let decoded = await decode(item);
    while (!decoded && !lifetime.signal.aborted) {
      deck.splice(deck.indexOf(item), 1);
      if (!deck.length) { failure = 'unavailable'; return; }
      item = nextExhibit(deck, previous, random);
      decoded = await decode(item);
    }
    while (decoded && !lifetime.signal.aborted) {
      exhibit = item;
      if (living?.original) comparisonFile = await sourceFor(item);
      edition++;
      fading = false;
      failure = '';
      await tick();
      if (lifetime.signal.aborted) return;
      desktop?.rememberMuseumExhibit(item.id);
      // The same exhibit supplies both the displayed plate and the foreground voice.
      const playing = play(item);
      const switching = deck.length > 1 && settings.museumOrder !== 'fixed';
      const next = switching ? nextExhibit(deck, item, random) : item;
      if (living) warmNext(switching ? next.id : undefined);
      const upcoming = switching ? decode(next) : Promise.resolve(decoded);
      const length = switching ? (living?.seconds ?? settings.museumDuration) * 1000 : Infinity;
      const untilEnd = expiry - performance.now();
      const untilTransition = length - (switching ? transitionMs : 0);
      const dwell = Math.min(untilTransition, untilEnd);
      if (Number.isFinite(dwell) && !await pause(Math.max(0, dwell))) return;
      if (!Number.isFinite(dwell)) { await playing; return; }
      if (untilEnd <= untilTransition || performance.now() >= expiry) {
        await stop();
        complete();
        return;
      }
      let nextImage = await upcoming;
      if (!nextImage) {
        deck.splice(deck.indexOf(next), 1);
        if (lifetime.signal.aborted) return;
        // Keep the verified current plate and voice while an unreadable one is skipped.
        const available = deck.filter((candidate) => candidate !== item);
        for (const candidate of available) {
          nextImage = await decode(candidate);
          if (nextImage) {
            await transition(playing);
            item = candidate;
            decoded = nextImage;
            break;
          }
          deck.splice(deck.indexOf(candidate), 1);
        }
        if (!nextImage) {
          if (Number.isFinite(expiry) && await pause(Math.max(0, expiry - performance.now()))) {
            await stop();
            complete();
          }
          return;
        }
      } else {
        await transition(playing);
        item = next;
        decoded = nextImage;
      }
    }
  }

  async function transition(playing: Promise<void>) {
    fading = true;
    const dwell = pause(transitionMs);
    await playing;
    audio?.dimHero();
    await dwell;
  }

  onMount(() => {
    if (mirror) {
      const deck = sceneDeck();
      let generation = 0;
      const follow = (id: string) => {
        const item = deck.find((candidate) => candidate.id === id);
        if (!item) return;
        const previous = ++generation;
        void decode(item).then((loaded) => {
          if (generation !== previous || lifetime.signal.aborted) return;
          if (loaded) { exhibit = item; edition++; failure = ''; }
          else failure = 'unavailable';
        });
      };
      const unsubscribe = desktop?.onMirrorExhibit?.(follow);
      void desktop?.currentMirrorExhibit?.().then((id) => { if (!generation && id) follow(id); }).catch(console.warn);
      return () => { unsubscribe?.(); void stop(); };
    }
    void rotate().catch((error) => { console.error('Museum rotation:', error); failure = 'unavailable'; void stop(); });
    let frame = 0;
    let last = 0;
    const samples = new Float32Array(512);
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (!wave || now - last < 90) return;
      last = now;
      const ctx = wave.getContext('2d');
      if (!ctx) return;
      const { width, height } = wave;
      ctx.clearRect(0, 0, width, height);
      const analyser = audio?.analyser;
      if (!analyser || !audio?.activeBirdIds.length) return;
      analyser.fftSize = samples.length;
      analyser.getFloatTimeDomainData(samples);
      ctx.beginPath();
      for (const [i, sample] of samples.entries()) {
        const x = width * i / (samples.length - 1);
        const y = height * (0.5 + Math.tanh(sample * 14) * Math.sin(Math.PI * i / (samples.length - 1)) * 0.45);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(75, 57, 38, 0.55)';
      ctx.stroke();
    };
    if (settings.museumWave) frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); void stop(); };
  });
</script>

<div class="museum" class:living-scene={Boolean(living)} class:center={settings.museumLayout === 'center'} class:wide={settings.museumLayout === 'wide'}
  class:auto={settings.museumLayout === 'auto'} style:--paper-light={settings.museumBrightness}>
  <header>
    <div class="museum-title">Birdscape <span>{t.title}</span></div>
    {#if browserPreview && !activeSound}
      <button class="preview-sound" onclick={enableSound}>{primary === 'zh' ? '播放森林声景' : 'Play forest soundscape'}</button>
    {:else if settings.clock}<time>{clock}</time>{/if}
  </header>
  {#if exhibit}
    <article class:fading data-exhibit={exhibit.id} data-voice-source={voice} style:--drift={edition % 2 ? '0px' : '5px'}>
      <figure>
        {#if living && !living.original}
          {#key exhibit.id}
            {@const item = exhibit}
            <LivingPlate bind:this={plate} id={item.id} file={item.plate.file}
              name={primary === 'zh' ? item.chinese : item.english} rate={living.rate}
              frame={() => audio?.heroMotion(item.synthesisId)} />
          {/key}
        {:else}
          <img src={comparisonFile ?? exhibit.plate.file} alt={primary === 'zh' ? exhibit.chinese : exhibit.english} draggable="false" />
        {/if}
      </figure>
      <section class="label">
        <div class="classification"><span>{exhibit.order}</span><span>{exhibit.family}</span></div>
        <h1 lang={primary === 'zh' ? 'zh-CN' : 'en'}>{primary === 'zh' ? exhibit.chinese : exhibit.english}</h1>
        {#if bilingual}<p class="english" lang="en">{exhibit.english}</p>{/if}
        <p class="latin"><i>{exhibit.scientific}</i></p>
        {#if voice}<p class="voice-source">{voice === 'sample' ? t.sampleVoice : t.physicalVoice}{#if voice === 'sample' && recordings[exhibit.id]?.trial} · {t.auditionVoice}{/if}</p>{/if}
        {#if settings.museumInfo && facts.length}
          <dl>
            {#each facts as fact (fact.key)}
              <div><dt>{t[fact.key]}{#if bilingual} <span lang="en">{museumWords.en[fact.key]}</span>{/if}</dt>
                <dd>{fact[primary]}{#if bilingual && fact.en}<span lang="en">{fact.en}</span>{/if}</dd>
              </div>
            {/each}
          </dl>
        {/if}
        <footer>
          <cite>{exhibit.plate.folio}</cite>
          <span>{exhibit.plate.author} · {exhibit.plate.year}</span>
        </footer>
        {#if settings.museumWave && !mirror}<canvas bind:this={wave} width="420" height="34" aria-label={t.wave}></canvas>{/if}
      </section>
    </article>
  {/if}
  {#if failure}<p class="failure" role="status">{t[failure]}</p>{/if}
</div>

<style>
  .museum {
    position: relative; width: 100%; min-height: 100dvh; padding: clamp(22px, 3.5vh, 44px) clamp(22px, 5vw, 112px);
    display: flex; flex-direction: column; color: #382c21;
    background:
      radial-gradient(ellipse at 44% 36%, #fffbeb68, transparent 67%),
      repeating-linear-gradient(126deg, #8e603908 0 1px, transparent 1px 4px),
      #eee6d2;
    filter: brightness(var(--paper-light));
    font-family: Baskerville, Georgia, 'Songti SC', 'Noto Serif CJK SC', serif;
  }
  header { display: flex; align-items: baseline; justify-content: space-between; border-bottom: 1px solid #78604455; gap: 20px; padding-bottom: 13px; color: #62513d }
  .museum-title { font-size: clamp(15px, 2.4vw, 24px); letter-spacing: .14em; font-variant: small-caps; white-space: nowrap }
  .museum-title span { font-variant: normal; margin-left: .65em; font-size: .63em; letter-spacing: .08em; border-left: 1px solid #78604455; padding-left: .9em }
  time { font-size: clamp(15px, 2.2vw, 21px); font-variant-numeric: tabular-nums; white-space: nowrap }
  article { flex: 1; display: grid; justify-content: center; justify-items: center; align-content: center; gap: clamp(15px, 3vh, 36px); padding-block: 18px 8px; opacity: 1; transition: opacity 1.5s ease; transform: translateY(var(--drift)); }
  .wide article { grid-template-columns: minmax(0, 1.45fr) minmax(0, .85fr); align-items: center; align-content: center; justify-items: center; gap: clamp(20px, 4vw, 88px) }
  article.fading { opacity: 0 }
  .living-scene { background-color: #f8f4e8; }
  .living-scene article { transform: none; }
  figure { margin: 0; min-width: 0; width: 100%; display: grid; place-items: center; }
  figure img { display: block; width: 100%; height: min(48vh, 580px); object-fit: contain; mix-blend-mode: multiply }
  .wide figure img { height: min(78vh, 1000px); }
  .label { width: min(100%, 470px); min-width: 0; overflow-wrap: anywhere; text-align: center; }
  .wide .label { text-align: left; justify-self: start }
  .classification { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 14px; color: #6d4d36; text-transform: uppercase; font-size: clamp(9px, 1.1vw, 12px); letter-spacing: .16em; }
  .wide .classification { justify-content: start }
  h1 { font-size: clamp(32px, 4.3vw, 67px); line-height: 1.08; font-weight: 500; margin: .27em 0 .05em; letter-spacing: -.015em; text-wrap: balance }
  .english { font-size: clamp(19px, 2.1vw, 31px); margin: 0 0 .35em; color: #5d4936 }
  .latin { font-size: clamp(16px, 1.7vw, 25px); color: #604b36; margin: .35em 0 .65em }
  .voice-source { margin: -.3em 0 .8em; color: #675342; font-size: clamp(11px, 1.05vw, 14px) }
  dl { margin: 12px 0; text-align: left; display: grid; gap: 7px; }
  dl div { display: grid; grid-template-columns: minmax(64px, .27fr) 1fr; gap: 7px; }
  dt { font-size: clamp(11px, 1.25vw, 14px); color: #6d4d36; font-weight: 600; }
  dd { margin: 0; font-size: clamp(11px, 1.4vw, 16px); line-height: 1.35 }
  dd span, dt span { display: block; color: #665641; }
  footer { border-top: 1px solid #78604455; padding-top: 9px; display: flex; flex-direction: column; gap: 2px; margin-top: 10px; color: #65543f; font-size: clamp(10px, 1.2vw, 14px) }
  canvas { display: block; max-width: 100%; height: 29px; margin-top: 6px }
  .preview-sound { border:1px solid #8f765b6e;background:#f5efdf;color:#3e3529;padding:.3rem .65rem;border-radius:.25rem;cursor:pointer; }
  .failure { text-align: center; font-size: 14px; color: #6d4d36 }
  @media (min-aspect-ratio: 4/3) and (min-width: 820px) {
    .auto article { grid-template-columns: minmax(0, 1.45fr) minmax(0, .85fr); align-items: center; justify-items: center; gap: clamp(20px, 4vw, 88px) }
    .auto figure img { height: min(78vh, 1000px) }
    .auto .label { text-align: left; justify-self: start }
    .auto .classification { justify-content: start }
  }
  @media (max-width: 680px) {
    .wide article { grid-template-columns: minmax(0, 1fr); }
    .wide figure img { height: 42vh; }
    figure img { height: 42vh; }
    dl { gap: 4px; }
  }
  @media (max-height: 660px) {
    .museum { padding-block: 15px; }
    article { gap: 10px; }
    h1 { font-size: clamp(24px, 4vw, 48px); }
    dl { gap: 3px; margin-block: 6px; }
  }
  @media (prefers-reduced-motion: reduce) { article { transition: none; } }
</style>
