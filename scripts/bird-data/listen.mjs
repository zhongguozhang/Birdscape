import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWav } from '../../vendor/lyrebird/app/scripts/lib/worklet-host.mjs';
import { naturalSample } from './natural-sample.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const batch = process.argv.includes('--batch');
const product = batch || process.argv.includes('--product');
const base = resolve(root, process.env.BIRDSCAPE_DATA_OUTPUT ?? (batch ? 'artifacts/v035' : product ? 'artifacts/v034' : 'artifacts/v032'));
const input = product ? join(root, 'artifacts/v033') : base;
const out = join(base, 'listening');
const read = (path) => JSON.parse(readFileSync(path));
const referenceDirectories = product ? [join(input, 'references'), join(batch ? join(root, 'artifacts/v034') : base, 'references')] : [join(input, 'references')];
const references = referenceDirectories.flatMap((directory) => {
  const manifest = join(directory, 'manifest.json');
  return existsSync(manifest) ? read(manifest).map((entry) => ({ ...entry, directory })) : [];
});
const review = product ? read(join(root, 'data/pilots/personal-review-v034.json')) : {};
const batchReport = batch ? read(join(base, 'curated.json')) : [];
const batchPlan = batch ? read(join(base, 'curation.json')).birds : [];
const batchSources = batch ? read(join(base, 'source-audio.json')) : [];
const batchStatus = batch && existsSync(join(base, 'candidate-status.json')) ? read(join(base, 'candidate-status.json')) : {};
const acceptedRatings = batch && existsSync(join(base, 'user-hearing.json')) ? read(join(base, 'user-hearing.json')).hearing : {};
const calibration = product ? read(join(input, 'cache/live-calibration.json')) : null;
const playback = {};
const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const external = (name, source) => {
  assert.equal(new URL(source).protocol, 'https:');
  return `<a href="${escape(source)}">${escape(name)}</a>`;
};
const audio = (name, filename) => `<label>${escape(name)}<audio controls preload="none" src="${escape(filename)}" aria-label="${escape(name)}"></audio></label>`;
mkdirSync(out, { recursive: true });

const ratings = { unheard: '暂未试听', natural: '自然', accepted: '可以接受', unnatural: '明显不自然' };
const rate = (id, result = 'unheard') => `<label class="rating">听感 <select data-review="${id}" aria-label="听感 ${id}">${Object.entries(ratings).map(([value, label]) =>
  `<option value="${value}"${value === result ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;

async function comparison(row) {
  if (row.error) return '';
  const profile = row.profile && read(join(root, row.profile));
  const quality = read(join(root, row.quality));
  if (batch && (quality.id === 'spilopelia_chinensis' || batchReport.some(({ id }) => id === quality.id))) return '';
  const source = dirname(join(root, row.quality));
  const synthesis = `${quality.id}-synth.wav`;
  copyFileSync(join(source, 'calibrated.wav'), join(out, synthesis));
  const heading = profile ? `<h2>${escape(profile.chinese)} <small>${escape(profile.english)}</small></h2>` : `<h2>${escape(row.name)}</h2>`;
  let original = '';
  let illustration = '';
  if (profile?.plate) {
    copyFileSync(join(source, profile.plate.file), join(out, profile.plate.file));
    illustration = `<figure><img loading="lazy" src="${escape(profile.plate.file)}" alt="${escape(profile.chinese)}科学图谱"><figcaption>${external(profile.plate.author, profile.plate.source)}</figcaption></figure>`;
  }
  const ref = quality.independentComparison?.reference;
  if (ref) {
    const originals = read(join(root, 'scripts/bird-data/profiles.json'))[row.name].independent.originals;
    const filename = join(root, originals, ref.file);
    if (existsSync(filename)) {
      assert.equal(createHash('sha256').update(readFileSync(filename)).digest('hex'), ref.sha256);
      const local = `${quality.id}-field${extname(ref.file)}`;
      copyFileSync(filename, join(out, local));
      original = `${audio('独立原始录音', local)}<p>${escape(ref.review)} ${external(ref.recordist, ref.source)} · ${external('录音许可', ref.license)}</p>`;
    }
  }
  for (const extra of references.filter(({ id }) => id === quality.id)) {
    assert.match(extra.file, /^[a-z0-9_-]+\.(?:wav|ogg|mp3|m4a)$/i);
    const filename = join(extra.directory, extra.file);
    assert.equal(createHash('sha256').update(readFileSync(filename)).digest('hex'), extra.sha256);
    const local = `${quality.id}-${extra.file}`;
    copyFileSync(filename, join(out, local));
    original += `${audio(extra.review, local)}<p>${external(extra.recordist, extra.source)} · ${external('录音许可', extra.license)}</p>`;
  }
  const credits = read(join(source, 'provenance.json')).recordings.map(({ evidence }) =>
    `${escape(evidence.recordist)} ${external(evidence.license, evidence.licenseUrl)}`).join(' · ');
  const status = row.privatePreview === 'PACKAGE_VALIDATED' ? '离线研究试听包' : '待审候选';
  if (!product) return `<article>${heading}<p><i>${escape(row.name)}</i> · ${status}</p>${illustration}${audio('Lyrebird 上游物理合成', synthesis)}${original}<p>拟合来源 ${credits}</p></article>`;
  const record = review[quality.id];
  const [bird] = read(join(source, 'inventory.json')).species;
  const file = `${quality.id}-continuous.wav`;
  const { signal, ...measured } = await naturalSample(bird, calibration);
  writeWav(join(out, file), signal);
  playback[quality.id] = measured;
  const metrics = `三窗最差类型中位音高偏差 ${record.pitchPercent.toFixed(2)}%${record.independentCoverage === null ?
    '' : ` · 独立参考频谱覆盖 ${record.independentCoverage}`}`;
  const origins = record.recordings.map((r) => [r.archive_id, r.licence,
    r.uri ? external(r.recordist, r.uri) : escape(r.recordist)].join(' · ')).join('<br>');
  return `<article id="${quality.id}" data-species="${quality.id}">${heading}<p><i>${escape(row.name)}</i> · Experimental</p>${illustration ||
    '<p class="muted">图谱待核实。</p>'}<p>${metrics}</p><p>${escape(batchStatus[quality.id]?.reason ?? record.blockers.join(' · '))}</p><p>${escape(record.rightsNote)}</p>${audio('代表鸣句', synthesis)}${audio('40 秒连续鸣唱', file)}${original ||
    '<p class="muted">当前没有可播放的原录音对照。</p>'}<details><summary>逐条来源</summary><p>${origins}</p></details>${rate(quality.id, record.hearing)}</article>`;
}

function batchComparison(row) {
  const recipe = batchPlan.find(({ id }) => id === row.id);
  const profile = recipe.profile;
  const image = `${row.id}-plate${extname(recipe.image)}`;
  copyFileSync(join(root, recipe.image), join(out, image));
  const render = `${row.id}-selected.wav`;
  copyFileSync(join(base, 'curated', row.id, 'continuous.wav'), join(out, render));
  const training = row.recordings.map(({ id }) => {
    const original = batchSources.find((entry) => entry.id === id);
    return { ...original, path: join(base, 'source-audio', original.file), title: '拟合原录音' };
  });
  const independent = recipe.comparison.map((entry) => {
    const field = references.find(({ sha256 }) => entry.sha256 === sha256);
    const origin = batchSources.find(({ sha256 }) => entry.sha256 === sha256);
    return field ? { ...field, path: join(field.directory, field.file), title: '独立原录音' } :
      { ...origin, path: join(base, 'source-audio', origin.file), title: '未参与拟合的原录音' };
  });
  const comparisons = [...training, ...independent].map((record, index) => {
    const name = `${row.id}-comparison-${index + 1}${extname(record.file)}`;
    assert.equal(createHash('sha256').update(readFileSync(record.path)).digest('hex'), record.sha256);
    copyFileSync(record.path, join(out, name));
    return `${audio(record.title, name)}<p>${external(record.recordist, record.source)} · ${external(record.licence ?? record.license, record.license)}</p>`;
  });
  const rating = acceptedRatings[row.id]?.inventoryHash === row.inventoryHash ? acceptedRatings[row.id].result : 'unheard';
  return `<article id="${row.id}" data-species="${row.id}" class="curated"><h2>${escape(profile.chinese)} <small>${escape(profile.english)}</small></h2>
<p><i>${escape(profile.species)}</i> · ${row.status === 'personal' ? '已入个人馆藏' : row.readyForHearing ? '个人用途已核 · 等待试听' : '个人用途已核 · 叫型待复核'}</p>
<figure><img loading="lazy" src="${image}" alt="${escape(profile.chinese)}科学图谱"><figcaption>${external(profile.plate.author, profile.plate.source)}</figcaption></figure>
<p>${escape(recipe.note)}</p>${audio('精选版 · 60 秒自然连续鸣唱', render)}
<details><summary>原录音对照与逐条许可</summary>${comparisons.join('')}</details>${rate(row.id, rating)}</article>`;
}

const comparisons = [];
for (const row of read(join(input, 'pack-summary.json'))) comparisons.push(await comparison(row));
const entries = comparisons.join('\n');
const hearingPriority = (row) => row.status === 'personal' ? 1 : row.readyForHearing ? 0 : 2;
const batchEntries = batchReport.slice().sort((a, b) => hearingPriority(a) - hearingPriority(b)).map(batchComparison).join('\n');
const curated = product && existsSync(join(base, 'dove-curated/index.html')) ?
  `<section class="curated"><h2>珠颈斑鸠精选版 <small>Spotted Dove</small></h2><p><i>Spilopelia chinensis</i> · ${existsSync(join(base, 'personal-packs/spilopelia_chinensis/manifest.json')) ?
    'Personal' : '待审精选版'}</p><p>独立授权来源 XC497557，保留两种低鸣节奏。</p><p><a href="../dove-curated/index.html">打开精选版、上游版和原始录音对照</a></p>${rate('spilopelia_chinensis-curated-v034',
    existsSync(join(base, 'dove-curated/user-hearing.json')) ? read(join(base, 'dove-curated/user-hearing.json')).result : 'unheard')}</section>` : '';
if (product) writeFileSync(join(base, 'candidate-playback.json'), JSON.stringify(playback, null, 2) + '\n');

const saveRatings = product ? `<script>
const choices = [...document.querySelectorAll('select[data-review]')];
const storageKey = 'birdscape-personal-hearing-${batch ? 'v035' : 'v034'}';
const hashes = ${JSON.stringify(Object.fromEntries(batchReport.map(({ id, inventoryHash }) => [id, inventoryHash])))};
const current = () => Object.fromEntries(choices.map(choice => [choice.dataset.review, choice.value]));
try {
  const previous = JSON.parse(localStorage.getItem(storageKey) || '{}');
  for (const choice of choices) {
    const id = choice.dataset.review;
    const value = hashes[id] ? previous[id]?.inventoryHash === hashes[id] && previous[id].result : previous[id];
    if ([...choice.options].some(option => option.value === value)) {
      choice.value = value;
    }
  }
} catch {}
const hearing = () => Object.fromEntries(Object.entries(current()).map(([id, result]) => [id, hashes[id] ? { result, inventoryHash: hashes[id] } : result]));
for (const choice of choices) choice.addEventListener('change', () => {
  try { localStorage.setItem(storageKey, JSON.stringify(hearing())); } catch {}
});
document.querySelector('#export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: '${batch ? '0.3.5' : '0.3.4'}', reviewedAt: new Date().toISOString(), hearing: hearing() }, null, 2)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'birdscape-hearing-${batch ? 'v035' : 'v034'}.json' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
</script>` : '';
writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Birdscape · 数据包试听</title><style>
body { margin: 0 auto; max-width: 56rem; padding: 2rem; background: #fcf8ed; color: #243525; font: 1rem/1.55 system-ui, sans-serif; }
h1, h2 { font-family: Georgia, 'Songti SC', serif; } small { font-size: .72em; color: #465b4e; } article { margin: 1.5rem 0; border-top: 1px solid #d2d1c5; padding-top: .5rem; }
figure { margin: 0 0 1rem; } img { display: block; width: auto; max-width: 100%; max-height: 17rem; } audio { display: block; width: min(100%, 32rem); } a { color: #2f6043; }
.muted { color: #536254; } .rating { display: block; margin-top: 1rem; } .curated { background: #e9ecdc; padding: 1.2rem; border-radius: .75rem }
button, select { font: inherit; padding: .25rem .55rem; color: #243525; background: #fffaf0; border: 1px solid #889583; border-radius: .35rem }
</style><main><h1>${batch ? '个人馆藏 · 批量听审' : product ? '个人馆藏 · 候选鸟鸣试听' : '鸟鸣数据包试听'}</h1>${product ?
  '<p>本机非商业研究试听。听感评价保存在当前浏览器，也可导出。录音许可另行审核。</p><button id="export">导出听感评价</button>' :
  '<p>本机非商业研究试听。合成曲目为固定 Lyrebird Worklet 的短鸣句。自然连续声景使用独立 Electron 预览。</p>'}
${batch ? '<p>精选版优先试听。请先听连续样本，再试听原录音，选择听感后导出评价。下方研究样本的评价只用于排查。</p>' : ''}
${batchEntries}${curated}${batch ? '<h2>其余候选研究样本</h2>' : ''}${entries}</main>${saveRatings}</html>`);
console.log(join(out, 'index.html'));
