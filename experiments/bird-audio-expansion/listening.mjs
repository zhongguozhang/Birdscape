import { PilotForest } from './audio-engine.mjs';

const { species, production } = await fetch('./catalog.json').then((response) => response.json());
const byId = (id) => document.getElementById(id);
const mode = byId('mode'), solo = byId('solo'), volume = byId('volume');
const play = byId('play'), stop = byId('stop'), status = byId('status');
let engine;
const staticPlayers = new Set();
const label = (text, tag = 'p') => Object.assign(document.createElement(tag), { textContent: text });
const link = (text, href) => Object.assign(document.createElement('a'), { textContent: text, href });
const roster = species.filter(({ forest }) => forest !== false);
byId('roster').textContent = '近景 ' + roster.filter((bird) => bird.layer === 0).map((bird) => bird.zh).join('、') +
  '｜中景 ' + roster.filter((bird) => bird.layer === 1).map((bird) => bird.zh).join('、') +
  '｜远景 ' + roster.filter((bird) => bird.layer === 2).map((bird) => bird.zh).join('、') + '。';
for (const bird of species) solo.append(new Option(bird.zh, bird.id));

function player(text, path) {
  const wrapper = label(text, 'label');
  const audio = document.createElement('audio');
  audio.preload = 'none';
  audio.controls = true;
  audio.src = path;
  audio.setAttribute('aria-label', text);
  wrapper.append(audio);
  staticPlayers.add(audio);
  audio.addEventListener('play', () => {
    for (const other of staticPlayers) if (other !== audio) other.pause();
    void stopPilot();
  });
  return wrapper;
}

for (const bird of species) {
  const card = document.createElement('article');
  card.append(label(bird.zh + ' · ' + bird.scientific, 'h3'));
  if (bird.plate) {
    const figure = document.createElement('figure');
    const image = Object.assign(document.createElement('img'), { src: bird.plate.path, alt: bird.zh + '科学图谱', loading: 'lazy' });
    figure.append(image, link(bird.plate.author + ' · 图版来源', bird.plate.source));
    card.append(figure);
  }
  const row = Object.assign(document.createElement('div'), { className: 'row' });
  row.append(player('A 原始真实录音', bird.origin.path), player('真实录音鸣句 · 电平匹配', bird.sample[0].matched),
    player('C Birdscape 拟合合成 · 电平匹配', bird.synth[0].path));
  if (bird.alternative) row.append(player('C 频谱重拟合对照', bird.alternative.path));
  card.append(row, label('D 可在连续声景中选择这个物种，用「纯真实鸣句」试听独立调度。', 'small'));
  const credit = label(bird.origin.recordist + ' · ', 'small');
  credit.append(link('原始出处', bird.origin.source), ' · ', link('录音许可', bird.origin.license));
  card.append(credit);
  const fitted = label('合成拟合来源 · ' + bird.fittedFrom.recordist + ' · ', 'small');
  fitted.append(link('原始出处', bird.fittedFrom.source), ' · ', link('拟合录音许可', bird.fittedFrom.license));
  card.append(fitted);
  if (!production.some(({ id }) => id === bird.id)) card.append(label('B 该物种未在本批取得通过归属核验的生产对照。', 'small'));
  byId('comparisons').append(card);
}
if (!production.length) byId('upstream').append(label('B 该组没有通过逐条归属与许可检查的本地音源。'));
for (const bird of production) {
  const card = document.createElement('article');
  card.append(label(bird.zh + ' · ' + bird.scientific, 'h3'), player('B Lyrebird 生产参数合成', bird.track.path));
  if (bird.comparison) {
    card.append(player('独立录音 · 电平匹配', bird.comparison.original), player('C Birdscape 拟合合成 · 电平匹配', bird.comparison.own));
    const origin = bird.comparison.origin;
    const independent = label(origin.recordist + ' · ', 'small');
    independent.append(link('独立录音来源', origin.source), ' · ', link('录音许可', origin.license));
    card.append(independent, label('独立录音为栖枝声。Birdscape 拟合素材为展示叫声，上游语料的叫型未确认。', 'small'));
  }
  if (bird.plate) {
    const figure = document.createElement('figure');
    figure.append(Object.assign(document.createElement('img'), { src: bird.plate.path, alt: bird.zh+'科学图谱', loading:'lazy' }),
      link(bird.plate.author+' · 图版来源', bird.plate.source)); card.append(figure);
  }
  const notes = document.createElement('details');
  notes.append(label('逐个试听所有合成音节', 'summary'));
  const row = Object.assign(document.createElement('div'), { className: 'row' });
  for (const note of bird.syllableTracks) row.append(player('音节 ' + note.id, note.path));
  notes.append(row);
  card.append(notes);
  const credit = label('生产模型的录音归属 ', 'small');
  for (const source of bird.recordings) credit.append(link(source.recordist, source.source), ' · ', link(source.licenceLabel, source.licence), ' ');
  card.append(credit);
  byId('upstream').append(card);
}

async function startPilot(scene = mode.value, seed = 20261201, bird = solo.value) {
  await stopPilot();
  for (const audio of staticPlayers) audio.pause();
  const started = new PilotForest(species, scene, seed, bird);
  engine = started;
  play.disabled = true;
  stop.disabled = false;
  status.textContent = '加载本地音源…';
  started.setVolume(volume.value);
  try {
    await started.start();
    if (engine === started) status.textContent = '播放中';
    return started.snapshot();
  } catch (error) {
    if (engine === started) {
      engine = undefined;
      play.disabled = false;
      stop.disabled = true;
      status.textContent = error.message;
      throw error;
    }
  }
}

async function stopPilot() {
  if (!engine) return;
  const old = engine;
  engine = undefined;
  await old.close();
  if (!engine) {
    play.disabled = false;
    stop.disabled = true;
    status.textContent = '已停止';
  }
  return old.snapshot();
}

play.addEventListener('click', () => { void startPilot().catch(console.error); });
stop.addEventListener('click', () => { void stopPilot(); });
volume.addEventListener('input', () => engine?.setVolume(volume.value));
window.addEventListener('pagehide', () => { void stopPilot(); });
window.birdPilot = { start: startPilot, stop: stopPilot, snapshot: () => engine?.snapshot(), species: species.map(({ id }) => id) };
