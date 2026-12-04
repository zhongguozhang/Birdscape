import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, extname } from 'node:path';

const id = /^[a-z][a-z0-9_-]*$/;
const sha256 = /^[a-f0-9]{64}$/;
const licences = new Set(['https://creativecommons.org/publicdomain/zero/1.0/',
  ...['by/4.0/', 'by-nc/4.0/', 'by-sa/3.0/', 'by-sa/4.0/', 'by-nc-sa/4.0/'].map((path) => `https://creativecommons.org/licenses/${path}`)]);
const sceneKeys = ['day', 'afternoon', 'valley', 'night'];
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const https = (value) => { try { return new URL(value).protocol === 'https:'; } catch { return false; } };
const translated = (value) => text(value?.zh) && text(value?.en);
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function addRecordedCollection(manifest, { birds, exhibits, copies, regions, personalSpecies }, localAsset, distribution = false) {
  const output = Object.create(null);
  if (!manifest) return output;
  const data = read(manifest);
  const directory = dirname(manifest);
  assert.ok(data.schema === 1 && data.scope === (distribution ? 'distribution' : 'local-noncommercial') && /^\d+\.\d+\.\d+$/.test(data.version));
  const credits = new Map(data.recordings.map((row) => [row.id, row]));
  assert.equal(credits.size, data.recordings.length);
  for (const [identifier, row] of credits) {
    assert.ok(id.test(identifier) && text(row.recordist) && text(row.rightsHolder) && https(row.source) &&
      licences.has(row.license) && sha256.test(row.sha256) && text(row.scientific));
  }
  for (const row of data.species) {
    assert.ok(id.test(row.id) && text(row.scientific) && text(row.english) && text(row.chinese) && !output[row.id]);
    assert.ok(distribution ? row.status === 'distribution' : ['audition', 'personal'].includes(row.status));
    assert.ok(Array.isArray(row.clips) && row.clips.length >= 2 && row.clips.length <= 30);
    assert.equal(new Set(row.clips.map((clip) => clip.id)).size, row.clips.length);
    assert.equal(new Set(row.clips.map((clip) => clip.sha256)).size, row.clips.length);
    const clips = row.clips.map((clip) => {
      const original = credits.get(clip.recording);
      assert.ok(original?.scientific === row.scientific && id.test(clip.id) && text(clip.callType) && text(clip.edit));
      assert.ok(Number.isFinite(clip.start) && clip.start >= 0 && Number.isFinite(clip.end) &&
        Number.isFinite(clip.duration) && clip.duration >= 0.2 && clip.duration <= 8 && Math.abs(clip.end - clip.start - clip.duration) < 0.09 &&
        Number.isFinite(clip.gain) && clip.gain >= 0.15 && clip.gain <= 3 && clip.quality === 'technical-pass');
      const file = localAsset(directory, clip);
      assert.equal(extname(file), '.ogg');
      const content = readFileSync(file);
      assert.ok(content.length <= 512 * 1024 && content.subarray(0, 4).toString() === 'OggS');
      const header = 27 + content[26];
      assert.ok(content.subarray(header, header + 8).toString() === 'OpusHead' && content[header + 9] === 1,
        'Expected a mono Opus phrase');
      const name = `recorded-${row.id}-${clip.id}-${clip.sha256.slice(0, 12)}.ogg`;
      copies.push({ image: file, name });
      return { id: clip.id, path: `/collection-assets/${name}`, duration: clip.duration, gain: clip.gain, callType: clip.callType };
    });
    if (row.status === 'personal') {
      const hearing = read(localAsset(directory, row.hearing));
      const fingerprint = createHash('sha256').update(row.clips.map((clip) =>
        `${clip.id}:${clip.sha256}:${clip.gain.toFixed(6)}:${clip.duration.toFixed(6)}:${clip.callType}`).join('\n')).digest('hex');
      assert.ok(hearing.species === row.id && hearing.fingerprint === fingerprint && ['natural', 'accepted'].includes(hearing.result) &&
        text(hearing.reviewedBy) && Number.isFinite(Date.parse(hearing.reviewedAt)), 'Missing recording audition for this exact version');
    }
    const existing = birds.find((bird) => bird.id === row.id);
    if (existing) {
      assert.equal(existing.scientific, row.scientific);
      assert.ok(exhibits.some(({ id }) => id === row.id));
    } else {
      assert.ok(!birds.some((bird) => bird.scientific.toLowerCase() === row.scientific.toLowerCase()));
      const exhibit = row.exhibit;
      assert.ok(exhibit?.scientific === row.scientific && text(exhibit.order) && text(exhibit.family) && translated(exhibit.range) &&
        translated(exhibit.habitat) && exhibit.sources?.length && exhibit.sources.every(https));
      const plate = exhibit.plate;
      assert.ok(plate && text(plate.author) && text(plate.folio) && https(plate.source) && https(plate.licenseSource) &&
        ['Public Domain', 'CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0'].includes(plate.license));
      const image = localAsset(directory, row.image);
      assert.ok(['.webp', '.jpg', '.jpeg', '.png'].includes(extname(image)));
      const name = `recorded-${row.id}-${row.image.sha256.slice(0, 12)}${extname(image)}`;
      copies.push({ image, name });
      exhibits.push({ ...exhibit, id: row.id, synthesisId: row.id, chinese: row.chinese, english: row.english,
        plate: { ...plate, file: `/collection-assets/${name}` } });
      birds.push({ id: row.id, scientific: row.scientific, common: row.english, names: { chinese: row.chinese, english: row.english },
        syllables: [], songs: [], gainCorrection: 1 });
      if (row.status === 'personal') personalSpecies.push(row.id);
    }
    assert.ok(id.test(row.region) && row.scenes.length && row.scenes.every((scene) => sceneKeys.includes(scene)));
    const group = regions[row.region] ??= { day: [], afternoon: [], valley: [], night: [] };
    for (const scene of row.scenes) if (!group[scene].includes(row.id)) group[scene].push(row.id);
    output[row.id] = { clips, trial: row.status === 'audition', distribution };
  }
  return output;
}
