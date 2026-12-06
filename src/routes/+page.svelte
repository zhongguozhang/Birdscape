<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Museum from '$lib/Museum.svelte';
  import MuseumSettings from '$lib/MuseumSettings.svelte';
  import type { BirdscapeAudio } from '$lib/audio';
  import type { ForestAudio } from '$lib/forest';
  import forestWords from '../../data/forest-i18n.json';
  import { defaults, words, type Desktop, type Language, type LoginState } from '$lib/settings';
  import { inCollection, type Bird } from '$lib/catalog';
  import { modes, type Mode } from '$lib/natural';
  import { loudness } from '$lib/output';
  import { livingIds } from '$lib/living/catalog';

  let settings = $state({ ...defaults });
  let desktop = $state.raw<Desktop>();
  let saver = $state(false);
  let mirror = $state(false);
  let living = $state<{ species?: string; original?: boolean; rate?: number; seconds?: number }>();
  let livingBrowser = $state(false);
  let login = $state<LoginState>('unavailable');
  let changingLogin = $state(false);
  let loginFailed = $state(false);
  let running = $state(false);
  let busy = $state(false);
  let ready = $state(false);
  let setup = $state<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  let error = $state<'' | 'error' | 'settingsError' | 'birdError' | 'audioError'>('');
  let catalogBirds = $state.raw<Bird[]>([]);
  let personalBirdIds = $state.raw<Set<string>>(new Set());
  let birds = $derived(catalogBirds.filter(({ id, songs }) => songs.length && (settings.museumCollection !== 'distribution' || !personalBirdIds.has(id))));
  let birdLabel = $state<typeof import('$lib/catalog').birdLabel>((bird) => bird.common);
  let deviceLanguage = $state<Language>('zh');
  let language = $derived(settings.language === 'system' ? deviceLanguage : settings.language);
  let t = $derived(words[language]);
  const comparisons = ['museumOld', 'livingSolo', 'livingForest', 'original', 'boosted', 'solo', 'scene'] as const;
  let comparison = $state<typeof comparisons[number]>('livingForest');
  let forestComparison = $derived(comparison === 'livingSolo' || comparison === 'livingForest');
  let auditionBirds = $derived(forestComparison ? catalogBirds.filter((bird) =>
    inCollection(bird, settings.museumCollection, settings.forestVoice)) : birds);
  let auditionBird = $derived(auditionBirds.find(({ id }) => id === settings.soloBird) ?? auditionBirds[0]);
  let listening = $derived({ ...t, ...forestWords[language] });
  $effect(() => { document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'; });
  let clock = $state('');
  let singing = $state<string[]>([]);
  let canvas = $state<HTMLCanvasElement>();
  let museum = $state<Museum>();
  let audio: BirdscapeAudio | ForestAudio | undefined;
  let disposed = false;
  let auditionOutput: 'original' | 'boosted' | 'natural' = 'boosted';

  async function start(ambient: boolean) {
    if (busy || disposed || (ambient ? !birds.length : !auditionBird)) return;
    busy = true;
    error = '';
    try {
      await audio?.close();
      if (!ambient && forestComparison) {
        const bird = auditionBird;
        const { ForestAudio } = await import('$lib/forest');
        if (disposed) return;
        const instance = await ForestAudio.create({ ...settings, forestScene: comparison === 'livingSolo' ? 'solo' :
          settings.forestScene === 'solo' ? 'dawn' : settings.forestScene });
        audio = instance;
        if (disposed) { await instance.close(); return; }
        instance.setHero(bird);
        instance.finishAfter(settings.minutes, () => {
          if (audio === instance) {
            audio = undefined;
            running = false;
          }
        });
        running = true;
        return;
      }
      const { BirdscapeAudio } = await import('$lib/audio');
      if (disposed) return;
      audio = await BirdscapeAudio.create();
      if (disposed) { await audio.close(); return; }
      const instance = audio;
      const natural = ambient || comparison === 'solo' || comparison === 'scene' || comparison === 'museumOld';
      const mode: Mode = ambient ? settings.mode : comparison === 'solo' || comparison === 'museumOld' ? 'single' : settings.mode === 'single' ? 'forest' : settings.mode;
      auditionOutput = natural ? 'natural' : comparison === 'original' ? 'original' : 'boosted';
      instance.setOutput(!natural && comparison === 'original' ? 'original' :
        !natural ? (settings.loudness === 'high' ? 'high' : 'enhanced') : settings.loudness);
      instance.setVolume(settings.volume, settings.muted);
      if (natural) {
        let selected = birds.filter((bird) => settings.birdIds.includes(bird.id));
        if (mode === 'single') selected = ambient && selected.length ? selected.slice(0, 1) : [birds.find((bird) => bird.id === settings.soloBird) ?? birds[0]];
        else if (!selected.length) {
          selected = [...birds];
          for (let i = selected.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [selected[i], selected[j]] = [selected[j], selected[i]];
          }
          selected = selected.slice(0, mode === 'quiet' ? 3 : mode === 'dawn' ? 6 : 5);
        }
        instance.startNatural(selected, { ...settings, mode, ...(comparison === 'museumOld' && !ambient ? { maxVoices: 1, minutes: 0 } : {}) }, () => {
          if (audio === instance) {
            audio = undefined;
            running = false;
            if (saver) desktop?.dismiss();
          }
        });
      } else instance.playBird(auditionBird.id, settings.maxVoices, true);
      running = true;
    } catch (cause) {
      console.error('Birdsong audio:', cause instanceof Error ? cause.name + ': ' + cause.message : String(cause));
      await audio?.close().catch(console.error);
      audio = undefined;
      running = false;
      error = 'audioError';
    } finally {
      busy = false;
    }
  }

  async function stop() {
    if (busy) return;
    busy = true;
    try {
      await audio?.close();
      audio = undefined;
      running = false;
    } finally { busy = false; }
  }

  async function save() {
    await tick();
    if (audio && 'setMix' in audio) audio.setMix(settings);
    else {
      if (auditionOutput === 'natural') audio?.setOutput(settings.loudness);
      if (auditionOutput === 'boosted') audio?.setOutput(settings.loudness === 'high' ? 'high' : 'enhanced');
      audio?.setVolume(settings.volume, settings.muted);
    }
    try {
      if (desktop) await desktop.save($state.snapshot(settings));
      else localStorage.setItem('birdscape', JSON.stringify(settings));
    } catch (cause) { console.error(cause); error = 'error'; }
  }

  async function preview(in3D = false) {
    if (desktop) {
      try { await desktop.preview(in3D); } catch (cause) { console.error(cause); error = 'error'; }
    } else if (in3D) location.assign('/?living');
    else await start(true);
  }

  async function toggleScreensaver() {
    if (!desktop || setup === 'saving') return;
    setup = 'saving';
    try {
      const applied = await desktop.save({ ...$state.snapshot(settings), auto: !settings.auto });
      settings.auto = applied.auto;
      settings.idleMinutes = applied.idleMinutes;
      setup = 'saved';
    } catch (cause) {
      console.error(cause);
      setup = 'failed';
    }
  }

  async function loadLoginStatus() {
    if (ready && !disposed && !saver && desktop?.loginStatus && !changingLogin) {
      try { login = await desktop.loginStatus(); }
      catch (cause) { console.warn('Login status:', cause); }
    }
  }

  async function changeLogin(open: boolean) {
    if (!desktop?.setLogin || changingLogin) return;
    changingLogin = true;
    loginFailed = false;
    try {
      login = await desktop.setLogin(open);
      loginFailed = open ? login === 'off' : login === 'on' || login === 'approval';
    } catch (cause) { console.error('Login setting:', cause); loginFailed = true; }
    finally { changingLogin = false; }
  }

  onMount(() => {
    deviceLanguage = navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
    desktop = (window as Window & { birdscape?: Desktop }).birdscape;
    const route = new URLSearchParams(location.search);
    if (route.has('living')) {
      const species = route.get('species');
      const time = Number(route.get('seconds'));
      living = { species: livingIds.find(id => id === species), original: route.has('original'), rate: route.get('fps') === '30' ? 30 : 15,
        seconds: route.has('metrics') && time >= 4 && time <= 900 ? time : undefined };
      livingBrowser = !desktop;
    }
    saver = route.has('saver') || livingBrowser;
    mirror = saver && route.has('mirror');
    const diagnosticWindow = window as Window & { birdscapeMetrics?: () => unknown };
    if (saver && route.has('metrics')) diagnosticWindow.birdscapeMetrics = () => museum?.metrics();
    desktop?.onStop(() => {
      disposed = true;
      if (museum) void museum.stop().finally(() => desktop?.dismiss());
      else if (audio) void audio.close().catch(console.error).finally(() => desktop?.dismiss());
      else desktop?.dismiss();
    });

    let frame = 0;
    void (async () => {
      try {
        settings = desktop ? await desktop.load() : {
          ...defaults, ...JSON.parse(localStorage.getItem('birdscape') ?? '{}')
        };
        if (!['system', 'zh', 'en'].includes(settings.language)) settings.language = 'system';
      } catch (cause) { console.error(cause); error = 'settingsError'; }
      if (living) settings = { ...settings, museum: true };
      if (livingBrowser) {
        settings = { ...settings, museum: true, museumCollection: 'distribution', museumOrder: 'random', forestVoice: 'mixed',
          clock: false, ...(route.get('lang') === 'en' ? { language: 'en' as const, museumLanguage: 'en' as const } : {}),
        };
      }
      if (desktop) {
        try {
          const locale = await desktop.systemLanguage();
          if (locale) deviceLanguage = locale.toLowerCase().startsWith('zh') ? 'zh' : 'en';
        } catch (cause) { console.warn('System language:', cause); }
      }
      if (disposed) return;
      ready = true;
      await tick();
      // The static HTML is the settings page. Confirm a frame of the hydrated route.
      if (desktop) {
        await new Promise<number>((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (disposed) return;
        desktop.ready(mirror ? 'mirror' : saver ? 'saver' : 'settings');
        void loadLoginStatus();
      }

      try {
        const catalog = await import('$lib/catalog');
        if (disposed) return;
        if (!catalog.birds.length) throw new Error('Empty birdsong catalog');
        birdLabel = catalog.birdLabel;
        catalogBirds = catalog.birds;
        personalBirdIds = catalog.personalSpecies;
      } catch (cause) {
        console.error(cause);
        error = 'birdError';
        return;
      }
      if (saver && !mirror && !settings.museum) {
        frame = requestAnimationFrame(draw);
        await start(true);
      }
    })();

    const samples = new Float32Array(512);
    let clockLanguage = language;
    let clockFormat = new Intl.DateTimeFormat(clockLanguage, { hour: '2-digit', minute: '2-digit' });
    const updateClock = () => {
      if (clockLanguage !== language) {
        clockLanguage = language;
        clockFormat = new Intl.DateTimeFormat(clockLanguage, { hour: '2-digit', minute: '2-digit' });
      }
      clock = clockFormat.format(new Date());
    };
    updateClock();
    const clockTimer = setInterval(updateClock, 1000);
    let previous = '';
    let paintedIdle = false;
    let last = 0;
    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      if (now - last < 32 || !canvas) return;
      last = now;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const width = canvas.width;
      const height = canvas.height;
      const names = [...new Set(audio?.activeBirdIds ?? [])].flatMap((id) => {
        const bird = catalogBirds.find((item) => item.id === id);
        return bird ? [birdLabel(bird, language)] : [];
      });
      const namesKey = names.join('|');
      if (previous !== namesKey) { previous = namesKey; singing = names; }
      if (paintedIdle && !names.length) return;
      paintedIdle = !names.length;
      ctx.clearRect(0, 0, width, height);
      if (!audio || samples.length !== audio.analyser.fftSize) {
        if (audio) audio.analyser.fftSize = samples.length;
        if (!audio) samples.fill(0);
      }
      if (paintedIdle) samples.fill(0);
      else audio?.analyser.getFloatTimeDomainData(samples);
      ctx.beginPath();
      for (let index = 0; index < samples.length; index++) {
        const x = (width * index) / (samples.length - 1);
        const taper = Math.sin(Math.PI * index / (samples.length - 1));
        const y = height * (0.5 + Math.tanh(samples[index] * 20) * taper * 0.45);
        if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, '#6ba29600');
      gradient.addColorStop(0.5, names.length ? '#b2dcca' : '#39574f');
      gradient.addColorStop(1, '#6ba29600');
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    if (!saver) frame = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      clearInterval(clockTimer);
      cancelAnimationFrame(frame);
      delete diagnosticWindow.birdscapeMetrics;
      void audio?.close().catch(console.error);
    };
  });
</script>

<svelte:window onfocus={loadLoginStatus} onkeydown={() => { if (saver) desktop?.dismiss(); }} onpointerdown={() => { if (saver) desktop?.dismiss(); }} onwheel={() => { if (saver) desktop?.dismiss(); }} />

<svelte:head><title>{t.title}</title></svelte:head>

<main class:saver class:museum-saver={saver && settings.museum}>
  {#if saver && settings.museum}
    {#if ready}<Museum bind:this={museum} {settings} {clock} {desktop} {mirror} {living} browserPreview={livingBrowser} complete={() => desktop?.dismiss()} />{/if}
  {:else}
  <div class="sound" class:hidden={!running && !saver && !error}>
    {#if saver && settings.clock}<time>{clock}</time>{/if}
    <canvas bind:this={canvas} width="1000" height="160" aria-label={t.wave}></canvas>
    <p class="birds">{singing.join(' · ')}</p>
    {#if error}<p role="alert">{t[error]}</p>{/if}
  </div>
  {#if !saver}
    <section>
      <h1>{t.title}</h1>
      <div class="actions lead">
        <button onclick={() => preview()} disabled={!ready || busy || !birds.length}>{t.preview}</button>
        <button onclick={() => preview(true)} disabled={!ready || busy || !birds.length}>{t.previewLiving}</button>
        {#if desktop}
          <button onclick={toggleScreensaver} disabled={!ready || (!settings.auto && !birds.length) || setup === 'saving'}>{settings.auto ? t.cancelScreensaver : t.setScreensaver}</button>
        {/if}
        <button onclick={() => { settings = { ...defaults }; setup = 'idle'; void save(); }} disabled={!ready || setup === 'saving'}>{t.reset}</button>
      </div>
      <p class="setup-status" class:setup-error={setup === 'failed'} role="status">
        {#if setup === 'failed'}{t.screensaverSaveError}
        {:else if setup === 'saved'}{settings.auto ? t.screensaverEnabled.replace('{minutes}', String(settings.idleMinutes)) : t.screensaverDisabled}
        {/if}
      </p>
      <MuseumSettings bind:settings {language} {save} />
      <div class="controls">
        <label>{t.language} <select bind:value={settings.language} onchange={save} disabled={!ready}><option value="system">{t.system}</option><option value="zh">{t.chinese}</option><option value="en">{t.english}</option></select></label>
        <label>{t.idle} <input type="number" min="1" max="120" bind:value={settings.idleMinutes} onchange={save} /></label>
        {#if desktop && settings.museum}
          <label>{t.displays} <select aria-label={t.displays} bind:value={settings.saverDisplays} onchange={save}>
            <option value="primary">{t.primaryDisplay}</option><option value="all">{t.allDisplays}</option>
          </select></label>
        {/if}
        {#if login !== 'unavailable'}
          <label><input type="checkbox" checked={login === 'on' || login === 'approval'} disabled={changingLogin}
            onchange={(event) => changeLogin(event.currentTarget.checked)} /> {t.loginAtLaunch}</label>
          {#if login === 'approval'}<small role="status">{t.loginApproval}</small>{/if}
          {#if loginFailed}<small role="status">{t.loginFailed}</small>{/if}
        {/if}
        <label>{t.volume} <input type="range" min="0" max="1" step="0.01" bind:value={settings.volume} oninput={save} /></label>
        <label>{t.gain} <select bind:value={settings.loudness} onchange={save}>{#each loudness as option}<option value={option}>{t[option]}</option>{/each}</select></label>
        <label>{t.density} <input type="range" min="0.25" max="2.5" step="0.25" bind:value={settings.density} onchange={save} /></label>
        <label>{t.interval} <input type="range" min="0.5" max="3" step="0.25" bind:value={settings.interval} onchange={save} /></label>
        <label>{t.voices} <input type="number" min="1" max="4" bind:value={settings.maxVoices} onchange={save} /></label>
        <label>{t.mode} <select bind:value={settings.mode} onchange={save}>{#each modes as mode}<option value={mode}>{t[mode]}</option>{/each}</select></label>
        <label>{t.duration} <select bind:value={settings.minutes} onchange={save}><option value={0}>{t.infinite}</option>{#each [15, 30, 60] as length}<option value={length}>{length} {t.minutes}</option>{/each}</select></label>
        <label>{t.birds} <select multiple size="3" bind:value={settings.birdIds} onchange={save}>{#each birds as bird (bird.id)}<option value={bird.id}>{birdLabel(bird, language)}</option>{/each}</select><button onclick={() => { settings.birdIds = []; void save(); }}>{t.random}</button></label>
        <div class="checks">
          <label><input type="checkbox" bind:checked={settings.muted} onchange={save} /> {t.mute}</label>
          <label><input type="checkbox" bind:checked={settings.clock} onchange={save} /> {t.clock}</label>
          <label><input type="checkbox" bind:checked={settings.auto} onchange={() => { setup = 'idle'; void save(); }} disabled={setup === 'saving'} /> {t.auto}</label>
        </div>
      </div>
      <div class="actions audition">
        <label>{t.bird}
          <select value={auditionBird?.id} onchange={(event) => { settings.soloBird = event.currentTarget.value; void save(); }}>
            {#each auditionBirds as bird (bird.id)}<option value={bird.id}>{birdLabel(bird, language)}</option>{/each}
          </select>
        </label>
        <label>{t.compare}
          <select bind:value={comparison}>{#each comparisons as option}<option value={option}>{listening[option]}</option>{/each}</select>
        </label>
        <button onclick={() => start(false)} disabled={!ready || busy || !auditionBird}>{t.play}</button>
        {#if running}<button onclick={stop} disabled={busy}>{t.stop}</button>{/if}
      </div>
    </section>
  {/if}
  {/if}
</main>

<style>
  :global(*) { box-sizing: border-box }
  :global(body) { margin: 0; background: #0d1a18; color: #d4e4db; font: 15px system-ui, sans-serif }
  main { min-height: 100vh; display: grid; align-content: center; justify-items: center; padding: 28px; background: radial-gradient(ellipse at 50% 65%, #19332c, #0b1716 75%) }
  .museum-saver { padding: 0; align-content: stretch; }
  section { width: min(100%, 660px); padding: 30px; border: 1px solid #486056; border-radius: 20px; background: #10221eee }
  h1 { margin: 0 0 25px; font-size: 30px; font-weight: 550 }
  select { max-width: 100% }
  .actions.lead { margin-block-start: 0 }
  .setup-status { margin: 10px 0 0; color: #b8cec2; font-size: 14px }
  .setup-status:empty { margin: 0 }
  .setup-error { color: #efbbaa }
  .controls { margin-top: 22px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 17px }
  label, .actions, .checks { display: flex; align-items: center; gap: 9px; flex-wrap: wrap }
  .checks { grid-column: 1 / -1; gap: 16px }
  input { accent-color: #a8c9b7 }
  input[type=number] { width: 60px }
  button, select, input[type=number] { background: #213930; color: inherit; border: 1px solid #537064; padding: 6px 10px; border-radius: 6px; font: inherit }
  button { cursor: pointer }
  button:disabled { opacity: 0.45; cursor: default }
  button:hover:not(:disabled) { background: #325346 }
  .actions { margin-block-start: 22px }
  .audition { border-block-start: 1px solid #385248; padding-block-start: 17px }
  .sound.hidden { display: none }
  .sound { width: min(85vw, 900px); text-align: center }
  canvas { width: 100%; height: 72px; display: block }
  .saver canvas { height: min(18vh, 160px) }
  .birds { min-height: 1.5em; color: #b1c9bd; letter-spacing: 0.08em }
  time { font-size: clamp(40px, 8vw, 110px); font-weight: 200; letter-spacing: 0.06em; font-variant-numeric: tabular-nums }
</style>
