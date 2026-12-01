import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';
import { Soundscape } from '../src/lib/natural.ts';
import { render, writeWav } from '../vendor/lyrebird/app/scripts/lib/worklet-host.mjs';

const [inventoryFile, sourcesFile, sourceDirectory, renders, calibrationFile, reviewFile, baseline] = process.argv.slice(2);
if (!inventoryFile || !sourcesFile || !sourceDirectory || !renders || !calibrationFile) {
  throw new Error('Usage: node scripts/pilot-listening.mjs fit.json recordings.json originals/ renders/ calibration.json|fallback [review.json] [baseline-renders/]');
}
const read = async (path) => JSON.parse(await readFile(path, 'utf8'));
const { species } = await read(inventoryFile);
const { recordings } = await read(sourcesFile);
const calibration = calibrationFile === 'fallback' ? null : await read(calibrationFile);
const review = reviewFile ? (await read(reviewFile)).species : {};
const originals = join(renders, 'originals');
await mkdir(originals, { recursive: true });
const escaped = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const audio = (path, label) => `<label>${escaped(label)}<audio controls preload="none" src="${escaped(path)}" aria-label="${escaped(label)}"></audio></label>`;
const blocks = [];

for (const bird of species) {
  const sources = recordings.filter(({ scientific }) => scientific === bird.scientific);
  const originalClips = [];
  for (const row of sources) {
    assert.equal(basename(row.file), row.file);
    const original = join(sourceDirectory, row.file);
    assert.equal(createHash('sha256').update(await readFile(original)).digest('hex'), row.sha256);
    await copyFile(original, join(originals, row.file));
    const part = review[bird.id];
    const role = !part ? '试制来源 / Pilot source' : row.id === part.fit ? '拟合录音 / Fit recording' : '独立录音 / Holdout recording';
    originalClips.push(`<div>${audio('originals/' + encodeURIComponent(row.file), role)}<p>${escaped(row.recordist)} · ${escaped(row.rightsHolder)} · <a href="${escaped(row.source)}">原始出处 / Source</a> · <a href="${escaped(row.license)}">${escaped(row.license.split('/').slice(-3, -1).join(' ').toUpperCase())}</a></p></div>`);
  }
  let seed = 20261201;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const scene = new Soundscape([bird], { mode: 'single', density: 1, interval: 1, maxVoices: 1, minutes: 0.6 }, 0, random);
  const entries = [];
  for (let now = 0; now < 36; now += 0.035) scene.tick(now, (entry) => entries.push(entry));
  const notes = entries.flatMap(({ phrase, start, gain }) => phrase.notes.map(({ syllable, offset }) =>
    ({ syllable: { ...syllable, level: syllable.level * gain }, at: start + offset })));
  const gaps = notes.slice(1).map((note, index) => Math.max(0, note.at - notes[index].at - notes[index].syllable.dur));
  const { signal } = await render(notes.map(({ syllable }) => syllable), gaps, { calibration });
  writeWav(join(renders, bird.id + '-natural.wav'), signal);

  const firstSong = `${bird.id}-${bird.songs[0].id}.wav`;
  const previews = [audio(firstSong, '合成鸣句 / Fitted phrase'), audio(bird.id + '-natural.wav', '生成鸣唱 / Generated singing')];
  if (baseline) previews.push(audio(relative(renders, join(baseline, firstSong)), 'V0.3 试制鸣句 / Previous pilot phrase'));
  const syllables = bird.syllables.map(({ id }) => audio(`syllables/${bird.id}-${id}.wav`, id));
  const chinese = review[bird.id]?.chinese ?? sources[0]?.chinese;
  const title = chinese ? `${chinese} · ${bird.common}` : bird.common;
  blocks.push(`<section><h2>${escaped(title)}</h2><i>${escaped(bird.scientific)}</i><div class="tracks">${originalClips.join('')}${previews.join('')}</div><details><summary>各合成音节 / Individual synthesized syllables</summary><div class="tracks">${syllables.join('')}</div></details></section>`);
}
await writeFile(join(renders, 'index.html'), `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Birdscape · 鸟鸣试制对照</title><style>
:root{color-scheme:light;background:#f5f0e3;color:#24382e;font:17px Georgia,'Songti SC',serif}body{max-width:920px;margin:36px auto;padding:0 20px;line-height:1.55}section{padding:16px 0;border-top:1px solid #9eab9a}h1,h2,p{margin:0 0 8px}.tracks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:16px;margin:12px 0}audio{display:block;width:100%;margin:4px 0}a{color:#285742}summary{cursor:pointer}
</style><main><h1>鸟鸣试制对照 · Birdsong pilot</h1><p>原始录音保留出处所列许可。合成音节、鸣句和生成鸣唱为本地听审样本，按峰值归一化。生成鸣唱记录了实时调度算法的一次固定种子输出。</p><p>Recordings retain the source licenses. Worklet WAVs are peak-normalized for this review. The longer example captures one seeded run of the live scheduler.</p>${blocks.join('')}</main></html>\n`);
