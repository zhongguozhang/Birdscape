<script lang="ts">
  import { collectionExhibits, museumWords, personalMuseum, type MuseumPreferences } from './museum';
  import { hasDistributionRecordings, hasRecordings } from './catalog';
  import type { Language } from './settings';
  import type { ForestPreferences } from './forest';
  import forestWords from '../../data/forest-i18n.json';

  let { settings = $bindable(), language, save }: { settings: MuseumPreferences & ForestPreferences; language: Language; save: () => void } = $props();
  const scenes = ['dawn', 'afternoon', 'valley', 'night', 'solo'] as const;
  let forest = $derived(forestWords[language]);
  const durations = [30, 60, 120, 300, 600];
  const orders = ['sequence', 'random', 'favorites', 'fixed'] as const;
  const layouts = ['auto', 'center', 'wide'] as const;
  let t = $derived(museumWords[language]);
  let exhibits = $derived(collectionExhibits(settings.museumCollection, settings.forestVoice));
  const favoriteExhibits = collectionExhibits('all', 'mixed');
</script>

<fieldset>
  <legend>{t.title}</legend>
  <label class="wide"><input type="checkbox" bind:checked={settings.museum} onchange={save} /> {t.enable}</label>
  {#if settings.museum}
    {#if personalMuseum}
      <label class="wide">{t.collection}
        <select aria-label={t.collection} bind:value={settings.museumCollection} onchange={save}>
          <option value="distribution">{t.distribution}</option>
          <option value="personal">{t.personal}</option>
          <option value="all">{t.all}</option>
        </select>
      </label>
      {#if !exhibits.length}<small class="wide">{t.empty}</small>{/if}
    {/if}
    {#if settings.museumCollection === 'distribution' ? hasDistributionRecordings : hasRecordings}
      <label class="wide">{forest.voiceMode}
        <select aria-label={forest.voiceMode} bind:value={settings.forestVoice} onchange={save}>
          <option value="physical">{forest.physicalMode}</option>
          <option value="sample">{forest.sampleMode}</option>
          <option value="mixed">{forest.mixedMode}</option>
        </select>
      </label>
      <small class="wide">{forest.voiceNote}</small>
    {/if}
    <label>{forest.scene}
      <select bind:value={settings.forestScene} onchange={save}>
        {#each scenes as scene}<option value={scene}>{forest[scene === 'solo' ? 'pure' : scene]}</option>{/each}
      </select>
    </label>
    {#if settings.forestScene !== 'solo'}<small class="wide">{forest.note}</small>{/if}
    <label>{forest.hero}<input type="range" min="0" max="1" step="0.05" bind:value={settings.forestHero} oninput={save} /></label>
    {#if settings.forestScene !== 'solo'}
      <label for="forest-activity">{forest.activity}</label>
      <select id="forest-activity" bind:value={settings.forestActivity} onchange={save}>
        <option value="hushed">{forest.hushed}</option>
        <option value="natural">{forest.naturalActivity}</option>
        <option value="lively">{forest.lively}</option>
      </select>
      <label>{forest.background}<input type="range" min="0" max="1" step="0.05" bind:value={settings.forestBackground} oninput={save} /></label>
      <label>{forest.depth}<input type="range" min="0" max="1" step="0.05" bind:value={settings.forestDepth} oninput={save} /></label>
      {#if settings.forestActivity === 'natural'}<label>{forest.voices}<select bind:value={settings.forestVoices} onchange={save}>
        {#each [4, 5, 6] as count}<option value={count}>{count}</option>{/each}
      </select></label>{/if}
    {/if}
    <label>{t.order}
      <select bind:value={settings.museumOrder} onchange={save}>
        {#each orders as order}<option value={order}>{t[order]}</option>{/each}
      </select>
    </label>
    {#if settings.museumOrder === 'fixed'}
      <label>{t.bird}<select bind:value={settings.museumBird} onchange={save}>
        {#each exhibits as item (item.id)}<option value={item.id}>{language === 'zh' ? item.chinese : item.english}</option>{/each}
      </select></label>
    {:else}
      <label>{t.interval}<select bind:value={settings.museumDuration} onchange={save}>
        {#each durations as seconds}<option value={seconds}>{seconds >= 300 ? `${seconds / 60} ${t.minutes}` : `${seconds} ${t.seconds}`}</option>{/each}
      </select></label>
    {/if}
    <label>{t.language}<select bind:value={settings.museumLanguage} onchange={save}>
      <option value="zh">{t.chinese}</option><option value="en">{t.english}</option><option value="both">{t.both}</option>
    </select></label>
    <label>{t.layout}<select bind:value={settings.museumLayout} onchange={save}>
      {#each layouts as layout}<option value={layout}>{t[layout]}</option>{/each}
    </select></label>
    <label>{t.brightness}<input type="range" min="0.25" max="1" step="0.05" bind:value={settings.museumBrightness} oninput={save} /></label>
    <div class="checks">
      <label><input type="checkbox" bind:checked={settings.museumInfo} onchange={save} /> {t.detail}</label>
      <label><input type="checkbox" bind:checked={settings.museumWave} onchange={save} /> {t.wave}</label>
    </div>
    <label class="wide">{t.favorites}<select aria-label={t.favorites} multiple size="3" bind:value={settings.museumFavorites} onchange={save}>
      {#each favoriteExhibits as item (item.id)}<option value={item.id}>{language === 'zh' ? item.chinese : item.english}</option>{/each}
    </select><small>{t.speciesCount.replace('{count}', String(favoriteExhibits.length))}</small></label>
    {#if exhibits.length < favoriteExhibits.length}
      <small class="wide">{t.playableCount.replace('{count}', String(exhibits.length))}</small>
    {/if}
    {#if settings.museumOrder === 'favorites' && !settings.museumFavorites.length}<small class="wide">{t.favoritesHint}</small>{/if}
  {/if}
</fieldset>

<style>
  fieldset { margin: 24px 0 0; padding: 14px 16px 17px; border: 1px solid #486056; border-radius: 10px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 13px; min-inline-size: 0 }
  legend { padding: 0 8px; color: #b8cec2 }
  label, .checks { display: flex; gap: 8px; align-items: center; flex-wrap: wrap }
  .wide { grid-column: 1 / -1 }
  select { background: #213930; color: inherit; border: 1px solid #537064; padding: 5px 7px; border-radius: 6px; font: inherit; max-width: 100% }
  input { accent-color: #a8c9b7 }
  small { color: #a9c2b4 }
  @media (max-width: 550px) { fieldset { grid-template-columns: minmax(0, 1fr) } }
</style>
